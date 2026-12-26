import { act, fireEvent, render, screen } from '@testing-library/react';
import ClipboardManager from '../components/apps/clipboard-manager';
import ColorPicker from '../apps/color_picker';
import PasswordGenerator from '../apps/password_generator';
import SubnetCalculator from '../apps/subnet-calculator';
import TimerStopwatch from '../apps/timer_stopwatch';

const fill = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('keeps a draft when the system clipboard is empty and can forget individual entries', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const readText = jest.fn().mockResolvedValueOnce('').mockResolvedValueOnce('second');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });
  try {
    render(<ClipboardManager />);
    fill('Clipboard text', 'keep');
    click('Read clipboard');
    await screen.findByText(/clipboard has no text/);
    expect(screen.getByLabelText('Clipboard text')).toHaveValue('keep');
    click('Read clipboard');
    await screen.findByText('Text added to history.');
    click('Remove entry 1');
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.getByLabelText('Clipboard text')).toHaveValue('second');
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});

it('accepts shorthand hex, catches invalid digits and restores the last valid swatch', () => {
  render(<ColorPicker />);
  fill('Hex color', 'f3a');
  click('Apply');
  expect(screen.getByText('rgb(255, 51, 170)')).toBeVisible();
  fill('Hex color', '123xyz');
  click('Apply');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByLabelText('Choose a color')).toHaveValue('#ff33aa');
  click('Choose #38BDF8');
  expect(screen.getByLabelText('Choose a color')).toHaveAttribute('value', '#38bdf8');
  expect(screen.getByLabelText('Hex color')).toHaveValue('#38BDF8');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('allows clearing and retyping a password length without clamping a partial entry', () => {
  render(<PasswordGenerator />);
  fill('Manual entry', '');
  expect(screen.getByLabelText('Manual entry')).toHaveValue(null);
  fill('Manual entry', '1');
  expect(screen.getByText('Generate')).toBeDisabled();
  fill('Manual entry', '18');
  click('Generate');
  expect((screen.getByLabelText('Generated password') as HTMLInputElement).value).toHaveLength(18);
  fill('Manual entry', '4.9');
  expect(screen.getByText('Generate')).toBeDisabled();
  expect(screen.getByLabelText('Generated password')).toHaveValue('');
  click('High security');
  expect(screen.getByLabelText('Manual entry')).toHaveValue(20);
});

it('handles pasted CIDR notation and reports the exact prefix boundary', () => {
  render(<SubnetCalculator />);
  fill('IPv4 address', '192.0.2.141/27');
  expect(screen.getByLabelText('CIDR prefix')).toHaveValue(27);
  expect(screen.getByText('192.0.2.128')).toBeVisible();
  expect(screen.getByText('5 host bits')).toBeVisible();
  fill('CIDR prefix', '33');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByText('192.0.2.128')).toBeNull();
  fill('CIDR prefix', '0');
  expect(screen.getByText('32 host bits')).toBeVisible();
});

it('keeps timer completion visible on the stopwatch tab and records separate lap intervals', () => {
  jest.useFakeTimers();
  try {
    render(<TimerStopwatch />);
    click('1 min');
    expect(screen.getByRole('timer')).toHaveTextContent('01:00');
    click('Start');
    fireEvent.click(screen.getByRole('tab', { name: 'Stopwatch' }));
    click('Start');
    act(() => { jest.advanceTimersByTime(58600); });
    click('Lap');
    act(() => { jest.advanceTimersByTime(1400); });
    click('Lap');
    expect(screen.getByRole('status')).toHaveTextContent('Time is up!');
    expect(screen.getByText('+00:01.40')).toBeVisible();
    expect(screen.getByRole('timer')).toHaveTextContent('01:00');
  } finally {
    jest.useRealTimers();
  }
});
