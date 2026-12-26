import { act, fireEvent, render, screen } from "@testing-library/react";
import ChessApp from "../components/apps/chess";

describe("Chess app smoke", () => {
  const originalMatchMedia = window.matchMedia;
  const originalFetch = global.fetch;

  beforeEach(() => {
    const canvas = document.createElement("canvas").getContext("2d")!;
    canvas.strokeRect = jest.fn();
    canvas.createRadialGradient = jest.fn(() => canvas.createLinearGradient(0, 0, 1, 1));
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvas);

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: jest.fn().mockImplementation(() => ({
        matches: false,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
      })),
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      text: async () => "",
    } as Response);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: originalMatchMedia,
    });
    global.fetch = originalFetch;
  });

  test("restored moves survive delayed training data and a hints change", async () => {
    localStorage.setItem("chess-session-v1", JSON.stringify({
      settings: { opponentMode: "local" }, game: { pgn: "1. e4 e5 *", paused: true },
    }));
    await act(async () => { render(<ChessApp />); });
    expect(screen.getByText("1. e4 e5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Show Mate-in-1/i }));
    expect(screen.getByText("1. e4 e5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("1. e4")).toBeInTheDocument();
  });

  test("invalid PGN import leaves the playable position and undo history untouched", async () => {
    localStorage.setItem("chess-session-v1", JSON.stringify({
      settings: { opponentMode: "local" }, game: { pgn: "1. e4 e5 *", paused: true },
    }));
    await act(async () => { render(<ChessApp />); });
    fireEvent.change(screen.getByLabelText("PGN file input"), {
      target: { files: [new File(["1. e4 e5 2. NotAMove"], "invalid.pgn", { type: "text/plain" })] },
    });
    expect(await screen.findByText(/Invalid PGN/)).toBeInTheDocument();
    expect(screen.getByText("1. e4 e5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("1. e4")).toBeInTheDocument();
  });

  test("renders without crashing when worker APIs are unavailable", () => {
    const originalWorker = global.Worker;
    // @ts-expect-error runtime check
    delete global.Worker;

    const { unmount } = render(<ChessApp />);
    expect(screen.getByLabelText("Chess board")).toBeInTheDocument();
    unmount();

    global.Worker = originalWorker;
  });

  test("a flipped board accepts e2 to e4 from the black perspective", async () => {
    await act(async () => { render(<ChessApp />); });
    fireEvent.change(screen.getByLabelText("Opponent"), { target: { value: "local" } });
    fireEvent.click(screen.getByRole("button", { name: "Flip to Black view" }));
    const board = screen.getByLabelText("Chess board");
    jest.spyOn(board, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 400, height: 400,
    } as DOMRect);
    fireEvent.click(board, { clientX: 175, clientY: 75 });
    fireEvent.click(board, { clientX: 175, clientY: 175 });
    expect(screen.getByText("1. e4")).toBeVisible();
  });

  test("local 2-player mode disables AI-only controls", async () => {
    await act(async () => { render(<ChessApp />); });

    const opponentSelect = screen.getByLabelText("Opponent");
    fireEvent.change(opponentSelect, { target: { value: "local" } });

    expect(screen.getByLabelText("Play As")).toBeDisabled();
    expect(screen.getByLabelText("AI Difficulty")).toBeDisabled();
  });
});
