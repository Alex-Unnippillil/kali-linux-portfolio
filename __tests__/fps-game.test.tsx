import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import FPSGame from '../components/apps/fps-game';

jest.mock('three', () => ({
  ...jest.requireActual('three'),
  WebGLRenderer: jest.fn(),
}));

let originalWebGL: PropertyDescriptor | undefined;
const renderer = {
  setSize: jest.fn(),
  render: jest.fn(),
  dispose: jest.fn(),
  forceContextLoss: jest.fn(),
};

beforeEach(() => {
  originalWebGL = Object.getOwnPropertyDescriptor(window, 'WebGL2RenderingContext');
  Object.defineProperty(window, 'WebGL2RenderingContext', { configurable: true, value: class {} });
  jest.mocked(THREE.WebGLRenderer).mockImplementation(() => renderer as unknown as THREE.WebGLRenderer);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  if (originalWebGL) Object.defineProperty(window, 'WebGL2RenderingContext', originalWebGL);
  else Reflect.deleteProperty(window, 'WebGL2RenderingContext');
});

it('explains unavailable WebGL without constructing a renderer', async () => {
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  render(<FPSGame />);
  expect(await screen.findByText(/WebGL 2 is unavailable/i)).toBeVisible();
  expect(THREE.WebGLRenderer).not.toHaveBeenCalled();
});

it('does not start a renderer after the canvas closes during module loading', async () => {
  const { unmount } = render(<FPSGame />);
  unmount();
  await act(async () => {});
  expect(THREE.WebGLRenderer).not.toHaveBeenCalled();
});

it('renders on demand and releases the pending frame, input and GPU resources', async () => {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  const cancel = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
  const removed = jest.spyOn(document, 'removeEventListener');
  const disposeGeometry = jest.spyOn(THREE.BoxGeometry.prototype, 'dispose');
  const disposeMaterial = jest.spyOn(THREE.MeshNormalMaterial.prototype, 'dispose');
  const { unmount } = render(<FPSGame />);
  await waitFor(() => expect(renderer.setSize).toHaveBeenCalled());
  expect(frames.size).toBe(1);
  const [id, draw] = Array.from(frames)[0];
  frames.delete(id);
  draw(1);
  expect(renderer.render).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  fireEvent(window, new Event('resize'));
  fireEvent(window, new Event('resize'));
  expect(frames.size).toBe(1);
  const pending = Array.from(frames.keys())[0];
  unmount();
  expect(cancel).toHaveBeenCalledWith(pending);
  expect(frames.size).toBe(0);
  expect(removed).toHaveBeenCalledWith('pointerlockchange', expect.any(Function));
  expect(disposeGeometry).toHaveBeenCalledTimes(1);
  expect(disposeMaterial).toHaveBeenCalledTimes(1);
  expect(renderer.dispose).toHaveBeenCalledTimes(1);
  expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
});
