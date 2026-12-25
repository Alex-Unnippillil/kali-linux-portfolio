import { act, renderHook, waitFor } from "@testing-library/react";
import useYouTubeLibrary from "../hooks/useYouTubeLibrary";
const response = (title: string) =>
  new Response(
    JSON.stringify({
      summary: { id: title, title, thumbnail: "" },
      directory: { playlists: [], sections: [] },
    }),
  );
afterEach(() => jest.restoreAllMocks());
test("a credential-free export resolves without a request or an error prompt", async () => {
  const env = process.env;
  process.env = { ...env, NEXT_PUBLIC_STATIC_EXPORT: "true", NEXT_PUBLIC_YOUTUBE_API_KEY: "" };
  try {
    const requests = jest.spyOn(global, "fetch");
    const { result } = renderHook(() => useYouTubeLibrary("channel"));
    await waitFor(() => expect(result.current.libraryUnavailable).toBe(true));
    expect(result.current.loadingDirectory).toBe(false);
    expect(result.current.directoryError).toBeNull();
    expect(requests).not.toHaveBeenCalled();
  } finally {
    process.env = env;
  }
});
test("a missing integration is distinct from a temporary outage", async () => {
  const requests = jest.spyOn(global, "fetch")
    .mockResolvedValueOnce(new Response(JSON.stringify({ configured: false })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Try later" }), { status: 503 }))
    .mockResolvedValueOnce(response("Connected"));
  const { result } = renderHook(() => useYouTubeLibrary("channel"));
  await waitFor(() => expect(result.current.libraryUnavailable).toBe(true));
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.directoryError).toBe("Try later"));
  expect(result.current.libraryUnavailable).toBe(false);
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.summary?.title).toBe("Connected"));
  expect(result.current.directoryError).toBeNull();
  expect(requests).toHaveBeenCalledTimes(3);
});

test("a public key never causes the server build to retry through Google in the browser", async () => {
  const env = process.env;
  process.env = { ...env, NEXT_PUBLIC_STATIC_EXPORT: "false", NEXT_PUBLIC_YOUTUBE_API_KEY: "fixture" };
  try {
    const requests = jest.spyOn(global, "fetch")
      .mockImplementation(async () => new Response(JSON.stringify({ error: "Retry later" }), { status: 503 }));
    const { result } = renderHook(() => useYouTubeLibrary("channel"));
    await waitFor(() => expect(result.current.directoryError).toBe("Retry later"));
    expect(requests).toHaveBeenCalledTimes(1);
    expect(String(requests.mock.calls[0][0])).toMatch(/^\/api\/youtube\/directory\?/);
    await act(async () => result.current.loadPage("list"));
    expect(result.current.pages.list.error).toBe("Retry later");
    expect(requests).toHaveBeenCalledTimes(2);
    expect(String(requests.mock.calls[1][0])).toMatch(/^\/api\/youtube\/playlist-items\?/);
  } finally {
    process.env = env;
  }
});

test("ignores a stale directory response when switching channels", async () => {
  let resolveFirst!: (value: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    resolveFirst = resolve;
  });
  const fetchMock = jest
    .spyOn(global, "fetch")
    .mockImplementation(async (input) =>
      String(input).includes("first-channel")
        ? pending
        : response("Second channel"),
    );
  const { result, rerender } = renderHook(
    ({ channel }) => useYouTubeLibrary(channel),
    { initialProps: { channel: "first-channel" } },
  );
  rerender({ channel: "second-channel" });
  await waitFor(() =>
    expect(result.current.summary?.title).toBe("Second channel"),
  );
  await act(async () => resolveFirst(response("Stale channel")));
  expect(result.current.summary?.title).toBe("Second channel");
  expect((fetchMock.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(
    true,
  );
});
test("closing YouTube cancels outstanding requests and ignores their late responses", async () => {
  let resolveRequest!: (value: Response) => void;
  const fetchMock = jest.spyOn(global, "fetch").mockImplementation(
    () => new Promise((resolve) => { resolveRequest = resolve; }),
  );
  const { result, unmount } = renderHook(() => useYouTubeLibrary("channel"));
  expect(result.current.loadingDirectory).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  unmount();
  expect((fetchMock.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
  await act(async () => resolveRequest(response("Late channel")));
  expect(result.current.directory).toBeNull();
});

test("a stalled API request ends with a retryable error instead of an endless spinner", async () => {
  jest.useFakeTimers();
  const fetchMock = jest.spyOn(global, "fetch").mockImplementation(
    (_input, options) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      }),
  );
  try {
    const { result, unmount } = renderHook(() =>
      useYouTubeLibrary("channel"),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20001);
    });
    expect(result.current.directoryError).toMatch(/too long/);
    expect(result.current.loadingDirectory).toBe(false);
    expect((fetchMock.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(
      true,
    );
    unmount();
  } finally {
    jest.useRealTimers();
  }
});
