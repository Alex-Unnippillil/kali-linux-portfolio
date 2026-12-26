import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SettingsProvider } from "../hooks/useSettings";
import NotificationCenter from "../components/common/NotificationCenter";
import SystemNotifications from "../components/common/SystemNotifications";
import Navbar from "../components/screen/navbar";
import WorkspaceSwitcher from "../components/panel/WorkspaceSwitcher";
import TaskbarMenu from "../components/context-menus/taskbar-menu";
import BatteryIndicator from "../components/ui/BatteryIndicator";

jest.mock("../components/menu/WhiskerMenu", () => () => null);
jest.mock("../components/ui/PerformanceGraph", () => () => null);

const workspaces = Array.from({ length: 4 }, (_, id) => ({
  id, label: `Workspace ${id + 1}`, openWindows: 0,
}));

beforeEach(() => localStorage.clear());

async function mountPanel() {
  localStorage.setItem("volume", "43");
  render(
    <SettingsProvider>
      <NotificationCenter>
        <SystemNotifications />
        <Navbar lockScreen={jest.fn()} shutDown={jest.fn()} />
      </NotificationCenter>
    </SettingsProvider>,
  );
  return screen.findByRole("button", { name: "Volume 43%" });
}

test("site audio uses Settings, supports mute and remembers the prior level", async () => {
  const trigger = await mountPanel();
  fireEvent.wheel(trigger, { deltaY: -1 });
  expect(trigger).toHaveAccessibleName("Volume 48%");
  fireEvent.wheel(trigger, { deltaY: 1, shiftKey: true });
  expect(trigger).toHaveAccessibleName("Volume 46%");
  fireEvent.click(trigger);
  const level = screen.getByRole("slider", { name: "Volume level" });
  expect(level).toHaveFocus();
  fireEvent.change(level, { target: { value: "58" } });
  await waitFor(() => expect(localStorage.getItem("volume")).toBe("58"));
  fireEvent.click(screen.getByRole("button", { name: "Mute" }));
  expect(level).toHaveValue("0");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button", { name: "Unmute" }));
  expect(screen.getByRole("slider")).toHaveValue("58");
});

test("opening another popover dismisses the first and the feed tracks real events", async () => {
  fireEvent.click(await mountPanel());
  act(() => {
    window.dispatchEvent(new CustomEvent("system-notification", {
      detail: { appId: "files", title: "Saved draft" },
    }));
  });
  const bell = screen.getByRole("button", { name: /Notifications · 1 unread/ });
  fireEvent.click(bell);
  expect(screen.queryByRole("slider")).toBeNull();
  expect(bell).toHaveAccessibleName("Notifications");
  const feed = within(screen.getByRole("dialog", { name: "Notifications" }));
  fireEvent.click(feed.getByRole("checkbox", { name: "Do not disturb" }));
  await waitFor(() => expect(localStorage.getItem("cc-dnd-enabled")).toBe("true"));
  fireEvent.click(feed.getByRole("button", { name: "Dismiss Saved draft" }));
  expect(feed.getByText("No notifications")).toBeVisible();
  const backdrop = document.querySelector("[data-panel-backdrop]")!;
  fireEvent.pointerDown(backdrop);
  expect(feed.getByText("No notifications")).toBeVisible();
  fireEvent.click(backdrop);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(bell).toHaveFocus();
});

test("power never claims a battery reading when the API is unavailable", async () => {
  render(<BatteryIndicator />);
  expect(await screen.findByText(/Battery information is unavailable/)).toBeVisible();
  expect(screen.queryByRole("meter")).toBeNull();
});

test("workspace arrows wrap and activate the desktop's existing select command", () => {
  const select = jest.fn();
  render(<WorkspaceSwitcher workspaces={workspaces} activeWorkspace={0} onSelect={select}
    isOpen={false} onToggle={jest.fn()} />);
  const switcher = within(screen.getByRole("group", { name: "Workspace switcher" }));
  fireEvent.keyDown(switcher.getByRole("button", { name: "Workspace 1" }), { key: "ArrowLeft" });
  expect(select).toHaveBeenCalledWith(3);
  expect(switcher.getByRole("button", { name: "Workspace 4" })).toHaveFocus();
});

test("a closed pin offers launch and unpin without window management actions", () => {
  const launch = jest.fn();
  render(<TaskbarMenu active pinned isRunning={false} onNewWindow={launch} workspaces={workspaces} />);
  expect(screen.getAllByRole("menuitem")).toHaveLength(2);
  expect(screen.getByRole("menuitem", { name: "Unpin from taskbar" })).toBeVisible();
  fireEvent.click(screen.getByRole("menuitem", { name: "Open application" }));
  expect(launch).toHaveBeenCalledTimes(1);
});

test("keyboard pin reordering dispatches canonical IDs in the displayed order", async () => {
  await mountPanel();
  act(() => {
    window.dispatchEvent(new CustomEvent("workspace-state", {
      detail: {
        workspaces, activeWorkspace: 0, runningApps: [],
        pinnedApps: ["One", "Two", "Three"].map(title => ({
          id: title.toLowerCase(), title, icon: "/icon.png",
        })),
      },
    }));
  });
  const commands: unknown[] = [];
  const record = (event: Event) => commands.push((event as CustomEvent).detail);
  window.addEventListener("taskbar-command", record);
  try {
    fireEvent.keyDown(screen.getByRole("button", { name: "One" }), { key: "ArrowRight", shiftKey: true });
    expect(commands).toEqual([{ action: "reorderPinned", order: ["two", "one", "three"] }]);
  } finally {
    window.removeEventListener("taskbar-command", record);
  }
});

test("clock opens a keyboard-navigable calendar, Escape restores focus", async () => {
  await mountPanel();
  const trigger = screen.getByRole("button", { name: /\d:\d/ });
  fireEvent.click(trigger);
  const calendar = await screen.findByRole("dialog", { name: "Calendar" });
  const grid = within(calendar).getByRole("grid");
  expect(within(grid).getAllByRole("columnheader").map(cell => cell.textContent))
    .toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  expect(within(grid).queryByRole("rowheader")).toBeNull();
  for (const row of within(grid).getAllByRole("row").slice(1)) {
    expect(within(row).getAllByRole("gridcell")).toHaveLength(7);
  }
  const day = () => calendar.querySelector('button[tabindex="0"]')!;
  await waitFor(() => expect(day()).toHaveFocus());
  const oldMonth = within(calendar).getByRole("grid").getAttribute("aria-labelledby")!;
  const oldHeading = document.getElementById(oldMonth)?.textContent;
  fireEvent.keyDown(day(), { key: "PageDown" });
  expect(document.getElementById(oldMonth)?.textContent).not.toBe(oldHeading);
  fireEvent.keyDown(day(), { key: "Escape" });
  expect(trigger).toHaveFocus();
});
