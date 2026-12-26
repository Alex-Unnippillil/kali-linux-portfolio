import { test, expect, type Page, type Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Provider fixtures must reach the page route even after a reload.
test.use({ serviceWorkers: "block" });

// Deterministic API fixtures test the real app/shell, not Google's availability or quota.
const playlists = [
  {
    id: "PL_LABS",
    title: "Engineering & security",
    description: "Engineering projects",
    itemCount: 4,
    thumbnail: "",
    publishedAt: "",
    privacyStatus: "public",
  },
  {
    id: "PL_LEARN",
    title: "Learning library",
    description: "Technical walkthroughs",
    itemCount: 3,
    thumbnail: "",
    publishedAt: "",
    privacyStatus: "public",
  },
];
const video = (videoId: string, title: string, position = 0) => ({
  videoId,
  title,
  position,
  thumbnail: `/test-thumbnails/${videoId}.svg`,
  description:
    "A practical walkthrough from the account playlist library. The description and video identity are preserved across browsing, searching, and saving.",
  publishedAt: "2026-09-01T12:00:00Z",
});
// The server and static client use different transports for the same library.
const clientApi = "https://www.googleapis.com/youtube/v3";
const directoryRequestPattern = process.env.PLAYWRIGHT_YOUTUBE_CLIENT === "1"
  ? clientApi + "/channels?**"
  : "**/api/youtube/directory?**";

// An export without a public key intentionally makes no directory request.
// Choose the contract before navigation so a server failure cannot switch to
// the saved library. PLAYWRIGHT_YOUTUBE_CLIENT=1 covers a keyed static build.
const offline = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true" &&
  process.env.PLAYWRIGHT_YOUTUBE_CLIENT !== "1";

async function offlineQueue(page: Page, seed = true) {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/youtube/") || request.url().startsWith(clientApi + "/")) {
      requests.push(url.pathname);
    }
  });
  if (seed) {
    await page.addInitScript((queue) => {
      if (window !== window.top || localStorage.getItem("youtube:watch-later") !== null) return;
      localStorage.setItem("youtube:watch-later", JSON.stringify(queue));
    }, [
      video("shared00001", "Inside the engineering portfolio"),
      video("learnvid001", "Cloud architecture walkthrough"),
    ].map(({ videoId, title, thumbnail }) => ({
      id: videoId, title, thumbnail,
      channelName: "Alex Unnippillil", channelId: "UCxPIJ3hw6AOwomUWh5B7SfQ",
    })));
  }
  return requests;
}

async function expectOfflineLibrary(app: Locator) {
  await expect(app.getByText("Live playlists are unavailable on this site.")).toBeVisible();
  await expect(app.getByRole("button", { name: "Enable network", exact: true })).toHaveCount(0);
  await expect(app.getByRole("button", { name: "Refresh channel playlists" })).toBeDisabled();
  await expect(app.getByRole("button", { name: "Browse playlist collections" })).toBeDisabled();
  await expect(app.getByRole("combobox", { name: "Choose a playlist" })).toBeDisabled();
  await expect(app.locator("iframe")).toHaveCount(0);
}

async function openSavedVideo(app: Locator, touch: boolean) {
  await expectOfflineLibrary(app);
  await activate(app.getByRole("button", { name: /^Watch later/ }), touch);
  await activate(app.getByRole("button", { name: "Watch Inside the engineering portfolio", exact: true }), touch);
}

function playlistPage(url: URL) {
  const lab = url.searchParams.get("playlistId") === "PL_LABS";
  const next = url.searchParams.has("pageToken");
  return next
    ? {
        items: [
          video(
            lab ? "nextlab0001" : "nextlearn01",
            lab ? "Advanced engineering" : "Learning next steps",
          ),
        ],
      }
    : {
        items: [
          video("shared00001", "Inside the engineering portfolio"),
          video(
            lab ? "labvideo001" : "learnvid001",
            lab
              ? "Building an accessible desktop for touch, keyboard, and mouse"
              : "Cloud architecture walkthrough",
            1,
          ),
        ],
        nextPageToken: lab ? "LAB_NEXT" : "LEARN_NEXT",
      };
}
async function fixture(page: Page) {
  await page.route("**/test-thumbnails/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><defs><linearGradient id="g"><stop stop-color="#182b46"/><stop offset="1" stop-color="#305968"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><circle cx="380" cy="100" r="100" fill="none" stroke="#a3c8ff" stroke-opacity=".3" stroke-width="30"/><text x="30" y="65" fill="#bed7ff" font-family="sans-serif" font-size="14" letter-spacing="3">CURATED LIBRARY</text><text x="30" y="143" fill="white" font-family="sans-serif" font-size="32">Engineering &amp; ideas</text><text x="30" y="232" fill="#b7c4d5" font-family="sans-serif" font-size="12">Visual test fixture · Not a live video thumbnail</text></svg>',
    }),
  );
  await page.route("**/api/youtube/directory?**", (route) =>
    route.fulfill({
      json: {
        summary: {
          id: "UCxPIJ3hw6AOwomUWh5B7SfQ",
          title: "Alex Unnippillil",
          thumbnail: "",
        },
        directory: {
          playlists,
          sections: [
            { sectionId: "all", sectionTitle: "Playlists", playlists },
          ],
        },
      },
    }),
  );
  await page.route("**/api/youtube/playlist-items?**", (route) =>
    route.fulfill({ json: playlistPage(new URL(route.request().url())) }),
  );
  // Static exports can use a browser-restricted public key. Intercept the
  // provider before navigation, including pagination and reloads.
  await page.route(clientApi + "/**", (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname.split("/").pop()) {
      case "channels":
        return route.fulfill({ json: { items: [{
          id: url.searchParams.get("id"), snippet: { title: "Alex Unnippillil" },
        }] } });
      case "channelSections":
        return route.fulfill({ json: { items: [] } });
      case "playlists":
        return route.fulfill({ json: { items: playlists.map((list) => ({
          id: list.id,
          snippet: { title: list.title, description: list.description },
          contentDetails: { itemCount: list.itemCount },
          status: { privacyStatus: list.privacyStatus },
        })) } });
      case "playlistItems": {
        const batch = playlistPage(url);
        return route.fulfill({ json: {
          nextPageToken: batch.nextPageToken,
          items: batch.items.map(({ videoId, thumbnail, ...snippet }) => ({
            snippet: {
              ...snippet, resourceId: { videoId },
              thumbnails: { high: { url: thumbnail } },
            },
          })),
        } });
      }
      default:
        throw new Error("Unexpected YouTube endpoint " + url.pathname);
    }
  });
  await page.route("https://www.youtube-nocookie.com/embed/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><body style="background:#111;color:white">YouTube player fixture</body></html>',
    }),
  );
}
async function activate(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}
async function noHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  expect(
    await page
      .getByRole("region", { name: "YouTube library" })
      .evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  ).toBe(true);
}
// Application scrolling must not move its fixed chrome or leave an empty window.
async function intactWindowLayout(page: Page) {
  const app = page.getByTestId("youtube-app");
  await expect.poll(async () => app.evaluate((node) => {
    const frame = node.closest(".opened-window")!;
    const host = node.closest(".windowMainScreen")!;
    const titlebar = frame.querySelector("[data-window-titlebar]")!;
    const nav = node.querySelector('nav[aria-label="Library navigation"]')!;
    const rect = node.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const titleRect = titlebar.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    return {
      chromeVisible: navRect.top >= titleRect.bottom - 1 && navRect.bottom <= hostRect.bottom + 1,
      appFillsHost: Math.abs(rect.bottom - hostRect.bottom) <= 2 && Math.abs(rect.top - hostRect.top) <= 2,
      hostNotScrolled: host.scrollTop === 0,
      frameNotScrolled: frame.scrollTop === 0,
    };
  })).toEqual({ chromeVisible: true, appFillsHost: true, hostNotScrolled: true, frameNotScrolled: true });
}
for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
]) {
  test(`YouTube browsing, playback, saving and rotation at ${viewport.width}px`, async ({
    browser,
    baseURL,
    browserName,
  }) => {
    const touch = viewport.width < 1000 && browserName !== "firefox";
    const context = await browser.newContext({
      viewport,
      // Only the mock provider requests in this context should supply playlist data.
      // A service worker can claim the page before WebKit reaches page.route.
      serviceWorkers: "block",
      hasTouch: touch,
      isMobile: viewport.width < 640 && browserName !== "firefox",
      baseURL,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await fixture(page);
      const requests = offline ? await offlineQueue(page) : [];
      await page.goto("/?app=youtube");
      const app = page.getByTestId("youtube-app");
      await expect(app).toBeVisible();
      if (offline) await openSavedVideo(app, touch);
      const enable = app.getByRole("button", {
        name: "Enable network",
        exact: true,
      });
      await expect(
        app.getByRole("button", {
          name: "Watch Inside the engineering portfolio",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        app.getByTitle("YouTube player for Inside the engineering portfolio", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(enable).toHaveCount(0);
      await expect(app.locator("iframe")).toHaveCount(1);
      await expect(app.locator("iframe")).not.toHaveAttribute(
        "src",
        /autoplay=1/,
      );
      if (viewport.width >= 1000) {
        await page
          .locator("#youtube")
          .getByRole("button", { name: "Window maximize", exact: true })
          .click();
      }
      const navigation = app.getByRole("navigation", {
        name: "Library navigation",
      });
      await expect(navigation).toBeVisible();
      const picker = navigation.getByRole("combobox", { name: "Choose a playlist" });
      if (offline) await expect(picker).toBeDisabled();
      else await expect(picker).toBeEnabled();
      await expect(app.locator("iframe")).toHaveAttribute("loading", "eager");
      await expect(app.locator("iframe")).toHaveAttribute(
        "referrerpolicy",
        "strict-origin-when-cross-origin",
      );
      // Player controls must remain unobscured by custom links or overlays.
      await expect(
        app.locator("iframe").locator("..").getByRole("link"),
      ).toHaveCount(0);
      if (viewport.width >= 1000) {
        await expect(page.locator("#youtube")).toHaveAttribute(
          "data-window-state",
          "maximized",
        );
      }
      const dimensions = await app.locator("iframe").boundingBox();
      expect(dimensions!.height).toBeLessThanOrEqual(
        Math.max(201, (dimensions!.width * 9) / 16 + 2),
      );
      await noHorizontalOverflow(page);
      await intactWindowLayout(page);
      if (offline) {
        await activate(app.getByRole("button", {
          name: "Remove Inside the engineering portfolio from Watch later", exact: true,
        }), touch);
        const savedIds = () => page.evaluate(() => JSON.parse(
          localStorage.getItem("youtube:watch-later") || "[]",
        ).map((item: { id: string }) => item.id));
        await expect.poll(savedIds).toEqual(["learnvid001"]);
        // Removing a playing entry should keep playback and allow saving it again.
        await activate(app.getByRole("button", { name: "Save video", exact: true }), touch);
        await expect.poll(savedIds).toEqual(["learnvid001", "shared00001"]);
        await expect(app.getByRole("button", { name: "Load more videos" })).toHaveCount(0);
      } else {
        await activate(
          app.getByRole("button", {
            name: "Save Inside the engineering portfolio for later",
            exact: true,
          }),
          touch,
        );
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                JSON.parse(localStorage.getItem("youtube:watch-later") || "[]")
                  .length,
            ),
          )
          .toBe(1);
        await activate(
          app.getByRole("button", { name: "Load more videos", exact: true }),
          touch,
        );
        await expect(
          app.getByRole("button", {
            name: "Watch Advanced engineering",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          app.getByRole("button", {
            name: "Watch Learning next steps",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          app.getByRole("button", {
            name: "Watch Inside the engineering portfolio",
            exact: true,
          }),
        ).toHaveCount(1);
      }
      await mkdir("portfolio-screenshots", { recursive: true });
      await page.screenshot({
        path: `portfolio-screenshots/${browserName}-youtube-library-${viewport.width}.png`,
        animations: "disabled",
      });
      await app
        .getByRole("region", { name: "YouTube library" })
        .evaluate((node) => node.scrollTo(0, 0));
      await intactWindowLayout(page);
      await page.screenshot({
        path: `portfolio-screenshots/${browserName}-youtube-overview-${viewport.width}.png`,
        animations: "disabled",
      });
      await activate(
        app.getByRole("button", {
          name: "Watch Inside the engineering portfolio",
          exact: true,
        }),
        touch,
      );
      const frame = app.getByTitle(
        "YouTube player for Inside the engineering portfolio",
        { exact: true },
      );
      await expect(frame).toBeVisible();
      await expect(
        app.getByRole("heading", {
          name: "Inside the engineering portfolio",
          exact: true,
        }),
      ).toBeFocused();
      await app.getByRole("searchbox").fill("no matching video");
      await expect(frame).toBeVisible();
      await expect(
        app.getByText(
          "Search covers loaded videos. The selected video stays ready above.",
        ),
      ).toBeVisible();
      await app.getByRole("searchbox").fill("");
      await noHorizontalOverflow(page);
      await intactWindowLayout(page);
      await page.screenshot({
        path: `portfolio-screenshots/${browserName}-youtube-watch-${viewport.width}.png`,
        animations: "disabled",
      });
      if (touch) {
        await page.setViewportSize({
          width: viewport.height,
          height: viewport.width,
        });
        await expect(frame).toBeVisible();
        await noHorizontalOverflow(page);
        await intactWindowLayout(page);
        await page.setViewportSize(viewport);
      } else {
        // A keyboard user can return to search without a global shortcut stealing other apps' input.
        await app
          .getByRole("heading", {
            name: "Inside the engineering portfolio",
            exact: true,
          })
          .press("/");
        await expect(app.getByRole("searchbox")).toBeFocused();
      }
      if (!offline) {
        await activate(
          app.getByRole("button", {
            name: "Open playlist Learning library",
            exact: true,
          }),
          touch,
        );
      }
      await expect(frame).toBeVisible();
      await expect(
        app.getByRole("button", {
          name: "Watch Cloud architecture walkthrough",
          exact: true,
        }),
      ).toBeVisible();
      await activate(
        app.getByRole("button", {
          name: "Watch Cloud architecture walkthrough",
          exact: true,
        }),
        touch,
      );
      await expect(
        app.getByTitle("YouTube player for Cloud architecture walkthrough"),
      ).toBeVisible();
      await expect(app.locator("iframe")).toHaveCount(1);
      const window = page.locator("#youtube");
      await activate(
        window.getByRole("button", { name: "Window close", exact: true }),
        touch,
      );
      await activate(
        page.getByRole("button", { name: "Applications menu", exact: true }),
        touch,
      );
      const menu = page.getByTestId("whisker-menu-dropdown");
      await menu
        .getByRole("searchbox", { name: "Search applications" })
        .fill("YouTube");
      await activate(
        menu
          .getByTestId("whisker-menu-app-list")
          .getByRole("button", { name: "YouTube", exact: true }),
        touch,
      );
      await expect(app).toBeVisible();
      await activate(app.getByRole("button", { name: /^Watch later/ }), touch);
      await expect(
        app.getByRole("button", {
          name: "Watch Inside the engineering portfolio",
          exact: true,
        }),
      ).toBeVisible();
      expect(errors).toEqual([]);
      if (offline) expect(requests).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

test("the first-visit hint is optional and does not replace the desktop", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#about")).toBeVisible();
  const help = page.getByRole("button", { name: "Desktop tips", exact: true });
  await expect(help).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Using this desktop" }),
  ).toHaveCount(0);
  await help.click();
  await expect(
    page.getByRole("complementary", { name: "Using this desktop" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close desktop tips", exact: true })
    .press("Escape");
  await expect(help).toBeFocused();
  await expect(page.locator("#about")).toBeVisible();
});


test("a fresh visitor opens YouTube from the launcher without enabling network", async ({ page }) => {
  await fixture(page);
  const requests = offline ? await offlineQueue(page, false) : [];
  await page.goto("/");
  await expect(page.locator("#about")).toBeVisible();
  await page.getByRole("button", { name: "Applications menu", exact: true }).click();
  const menu = page.getByTestId("whisker-menu-dropdown");
  await menu.getByRole("searchbox", { name: "Search applications" }).fill("YouTube");
  await menu.getByTestId("whisker-menu-app-list")
    .getByRole("button", { name: "YouTube", exact: true }).click();
  const app = page.getByTestId("youtube-app");
  if (offline) {
    await expectOfflineLibrary(app);
    await app.getByRole("button", { name: /^Watch later/ }).click();
    await expect(app.getByText("Your next watch starts here")).toBeVisible();
    await expect(app.locator("iframe")).toHaveCount(0);
    expect(requests).toEqual([]);
    return;
  }
  await expect(app.getByRole("button", {
    name: "Watch Inside the engineering portfolio", exact: true,
  })).toBeVisible();
  await expect(app.getByTitle("YouTube player for Inside the engineering portfolio", {
    exact: true,
  })).toBeVisible();
  await expect(app.getByRole("button", { name: "Enable network", exact: true })).toHaveCount(0);
  await expect(app.locator("iframe")).not.toHaveAttribute("src", /autoplay=1/);
});

test("opening YouTube loads immediately despite an old network opt-out, including after reload", async ({ page }) => {
  await fixture(page);
  const requests = offline ? await offlineQueue(page) : [];
  await page.goto("/");
  await expect(page.locator("#about")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("allow-network", "false"));
  const directoryRequest = offline ? null : page.waitForRequest(directoryRequestPattern);
  await page.goto("/?app=youtube");
  const app = page.getByTestId("youtube-app");
  if (offline) await openSavedVideo(app, false);
  else await directoryRequest;
  await expect(app.getByRole("button", { name: "Enable network", exact: true })).toHaveCount(0);
  await expect(app.getByTitle("YouTube player for Inside the engineering portfolio", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("allow-network"))).toBe("false");
  const reloadRequest = offline ? null : page.waitForRequest(directoryRequestPattern);
  await page.reload();
  if (offline) await openSavedVideo(app, false);
  else await reloadRequest;
  if (offline) expect(requests).toEqual([]);
  await expect(app.getByTitle("YouTube player for Inside the engineering portfolio", { exact: true })).toBeVisible();
  await expect(app.locator("iframe")).not.toHaveAttribute("src", /autoplay=1/);
  expect(await page.evaluate(() => localStorage.getItem("allow-network"))).toBe("false");
});

test("YouTube keeps local videos available when the channel cannot load", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /connect-src|Content Security Policy/i.test(message.text()))
      errors.push("Browser blocked the library request");
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await fixture(page);
  await page.route("**/api/youtube/directory?**", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.route(clientApi + "/**", (route) =>
    route.fulfill({ status: 503, json: { error: { message: "Temporarily unavailable" } } }),
  );
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("youtube:watch-later", JSON.stringify([{
    id: "localvid001", title: "Saved walkthrough", thumbnail: "",
    channelName: "Alex Unnippillil", channelId: "UCxPIJ3hw6AOwomUWh5B7SfQ",
  }])));
  await page.goto("/?app=youtube");
  const app = page.getByTestId("youtube-app");
  const retry = app.getByRole("button", { name: "Try again" });
  if (process.env.PLAYWRIGHT_YOUTUBE_CLIENT === "1") {
    await expect(app.getByRole("alert")).toContainText("Could not load playlists");
    const request = page.waitForRequest(directoryRequestPattern);
    await retry.click();
    await request;
    await expect(retry).toBeVisible();
  } else {
    await expect(app.getByText("Live playlists are unavailable on this site.")).toBeVisible();
    await expect(retry).toHaveCount(0);
    await expect(app.getByRole("button", { name: "Refresh channel playlists" })).toBeDisabled();
  }
  const channel = app.getByRole("link", { name: /Alex/ });
  await expect(channel).toHaveAttribute(
    "href", "https://www.youtube.com/channel/UCxPIJ3hw6AOwomUWh5B7SfQ/playlists",
  );
  await expect(channel).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(channel).toBeInViewport({ ratio: 0.99 });
  await noHorizontalOverflow(page);
  await expect(app.locator("iframe")).toHaveCount(0);
  await app.getByRole("button", { name: /^Watch later/ }).click();
  await app.getByRole("button", { name: "Watch Saved walkthrough", exact: true }).click();
  await expect(app.getByTitle("YouTube player for Saved walkthrough")).toBeVisible();
  await app.getByRole("region", { name: "Video collection" })
    .getByRole("button", { name: "Remove Saved walkthrough from Watch later" }).click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("youtube:watch-later") ?? "null"),
  )).toEqual([]);
  await page.reload();
  await app.getByRole("button", { name: /^Watch later/ }).click();
  await expect(app.getByText("Your next watch starts here")).toBeVisible();
  await expect(app.locator("iframe")).toHaveCount(0);
  expect(errors).toEqual([]);
});
