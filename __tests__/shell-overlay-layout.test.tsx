import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import WhiskerMenu from "../components/menu/WhiskerMenu";

let initialWidth: number;
let initialHeight: number;
let initialViewport: VisualViewport | null;
beforeEach(() => {
  initialWidth = window.innerWidth;
  initialHeight = window.innerHeight;
  initialViewport = window.visualViewport;
});
function viewport(width: number, height: number, coarse = false) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: height,
  });
  jest.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches:
      query === "(any-pointer: coarse)"
        ? coarse
        : query.includes("min-width") && width >= 640,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
}
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: initialWidth,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: initialHeight,
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: initialViewport,
  });
});
test("landscape launcher fills the available height below the top panel", () => {
  viewport(844, 390, true);
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: undefined,
  });
  jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    top: 45,
    bottom: 390,
    left: 0,
    right: 570,
    width: 570,
    height: 345,
    x: 0,
    y: 45,
    toJSON: () => ({}),
  });
  render(<WhiskerMenu />);
  fireEvent.keyDown(window, { key: "F1", altKey: true });
  const menu = screen.getByTestId("whisker-menu-dropdown");
  expect(menu).toHaveStyle({ maxHeight: "345px" });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: 360,
  });
  fireEvent(window, new Event("resize"));
  expect(menu).toHaveStyle({ maxHeight: "315px" });
});
