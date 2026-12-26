import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AsciiArt from '../../../components/apps/ascii_art';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalBitmap = global.createImageBitmap;

beforeEach(() => {
  localStorage.clear();
  URL.createObjectURL = jest.fn(() => 'blob:image');
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  global.createImageBitmap = originalBitmap;
});

it('converts a small image with valid density and closes the bitmap and URL', async () => {
  const close = jest.fn();
  global.createImageBitmap = jest.fn().mockResolvedValue({ width: 16, height: 8, close });
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: jest.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]) }),
  } as unknown as CanvasRenderingContext2D);
  const { unmount } = render(<AsciiArt />);
  fireEvent.change(screen.getByRole('combobox', { name: /preset/i }), { target: { value: 'binary' } });
  const image = new File(['sample'], 'image.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText('Choose an image'), { target: { files: [image] } });
  await waitFor(() => expect(screen.getByLabelText('ASCII preview')).toHaveTextContent('01'));
  expect(screen.getByLabelText('ASCII preview')).not.toHaveTextContent('undefined');
  expect(screen.getByLabelText('ASCII dimensions')).toHaveTextContent('2 characters wide · 1 line');
  expect(close).toHaveBeenCalledTimes(1);
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image');
});

it('keeps typed markup literal through undo, redo and returning to image mode', () => {
  render(<AsciiArt />);
  fireEvent.click(screen.getByRole('button', { name: 'Typing Mode' }));
  const editor = screen.getByLabelText('ASCII editor');
  fireEvent.change(editor, { target: { value: '<b>ASCII</b>&' } });
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(editor).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
  fireEvent.click(screen.getByRole('button', { name: 'Image Mode' }));
  expect(screen.getByLabelText('ASCII preview')).toHaveTextContent('<b>ASCII</b>&');
  expect(screen.getByLabelText('ASCII preview').querySelector('b')).toBeNull();
});
