import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ContactApp from '../components/apps/contact';

const originalStorage = Object.getOwnPropertyDescriptor(navigator, 'storage');
const saved = { name: 'Taylor', email: 'local@example.invalid', message: 'A local draft' };
const getDirectory = jest.fn();

beforeEach(() => {
  let contents = JSON.stringify({ name: '', email: '', message: '' });
  getDirectory.mockReset().mockResolvedValue({
    getFileHandle: async () => ({
      getFile: async () => ({ text: async () => contents }),
      createWritable: async () => ({
        write: async (value: string) => { contents = value; },
        close: async () => {},
      }),
    }),
  });
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { getDirectory } });
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalStorage) Object.defineProperty(navigator, 'storage', originalStorage);
  else Reflect.deleteProperty(navigator, 'storage');
});

const field = (label: string) => screen.getByLabelText(label);
const discard = () => fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));

it('preserves a canceled draft and queues the confirmed discard before reopening', async () => {
  const first = render(<ContactApp />);
  await waitFor(() => expect(field('Name')).toBeEnabled());
  fireEvent.change(field('Name'), { target: { value: saved.name } });
  fireEvent.change(field('Email'), { target: { value: saved.email } });
  fireEvent.change(field('Message'), { target: { value: saved.message } });
  first.unmount();

  const second = render(<ContactApp />);
  await waitFor(() => expect(field('Message')).toHaveValue(saved.message));
  jest.mocked(window.confirm).mockReturnValueOnce(false);
  discard();
  expect(field('Name')).toHaveValue(saved.name);
  expect(field('Email')).toHaveValue(saved.email);
  expect(field('Message')).toHaveValue(saved.message);
  discard();
  second.unmount();

  render(<ContactApp />);
  await waitFor(() => expect(field('Name')).toBeEnabled());
  for (const label of ['Name', 'Email', 'Message']) expect(field(label)).toHaveValue('');
  expect(window.confirm).toHaveBeenCalledTimes(2);
});

it('warns if storage cannot discard the draft and offers retry', async () => {
  render(<ContactApp />);
  await waitFor(() => expect(field('Name')).toBeEnabled());
  fireEvent.change(field('Name'), { target: { value: saved.name } });
  await waitFor(() => expect(getDirectory).toHaveBeenCalledTimes(2));
  getDirectory.mockRejectedValueOnce(new Error('storage unavailable'));
  discard();
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be erased');
  discard();
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});
