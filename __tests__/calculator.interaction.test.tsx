import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { all, create } from 'mathjs';
import Calculator from '../apps/calculator';

const math = create(all);

describe('Calculator interactions', () => {
  beforeEach(() => {
    window.localStorage.clear();
    (globalThis as any).math = math;
  });

  it('evaluates programmer and modulus buttons and recovers from invalid memory input', async () => {
    render(<Calculator />);
    const display = await screen.findByLabelText('Calculator display') as HTMLInputElement;
    await act(async () => { await Promise.resolve(); });
    const click = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));
    fireEvent.change(display, { target: { value: '12+' } });
    click('add to memory');
    expect(display).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('calc-status-message')).toHaveTextContent('Missing operand');
    click('clear');
    click('seven');
    click('modulus');
    click('three');
    click('equals');
    expect(display).toHaveValue('1');
    click('toggle programmer mode');
    fireEvent.change(screen.getByLabelText('Number base'), { target: { value: '16' } });
    fireEvent.change(display, { target: { value: 'AF' } });
    click('bitwise and');
    click('three');
    click('equals');
    expect(display).toHaveValue('3');
    fireEvent.change(display, { target: { value: '12345' } });
    display.setSelectionRange(1, 4);
    fireEvent.click(screen.getByRole('button', { name: 'backspace' }));
    expect(display).toHaveValue('15');
  });

  it('updates the summary region when history changes', async () => {
    render(<Calculator />);

    const display = await screen.findByLabelText('Calculator display');
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.change(display, { target: { value: '1+1' } });
    fireEvent.click(screen.getByRole('button', { name: /equals/i }));

    await waitFor(() => {
      expect(screen.getByTestId('calc-summary-history')).toHaveTextContent('1+1 = 2');
    });
  });

  it('toggles the keyboard shortcuts helper with the ? key', async () => {
    render(<Calculator />);

    expect(await screen.findByText('Evaluate expression')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /equals/i }), { key: '?', code: 'Slash', shiftKey: true });

    await waitFor(() => {
      expect(screen.queryByText('Evaluate expression')).not.toBeInTheDocument();
    });

    fireEvent.keyDown(screen.getByRole('button', { name: /equals/i }), { key: '?', code: 'Slash', shiftKey: true });

    await waitFor(() => {
      expect(screen.getByText('Evaluate expression')).toBeInTheDocument();
    });
  });

  it('loads a history expression back into the display when selected', async () => {
    render(<Calculator />);

    const display = await screen.findByLabelText('Calculator display');
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.change(display, { target: { value: '7*6' } });
    fireEvent.click(screen.getByRole('button', { name: /equals/i }));

    await waitFor(() => {
      expect(screen.getByTestId('calc-summary-history')).toHaveTextContent('7*6 = 42');
    });

    fireEvent.click(screen.getByRole('button', { name: /toggle history/i }));

    const historyEntry = await screen.findByRole('button', { name: /load 7\*6 from history/i });
    fireEvent.click(historyEntry);

    expect(display).toHaveValue('7*6');
    expect(screen.getByTestId('calc-status-message')).toHaveTextContent('Loaded "7*6" from tape.');
  });
});


it('does not consume another application’s typing or native display editing', async () => {
  const { container } = render(<><Calculator /><input aria-label="Other application" /></>);
  const display = await screen.findByLabelText('Calculator display');
  await act(async () => { await Promise.resolve(); });
  fireEvent.change(display, { target: { value: '12345' } });
  const other = screen.getByLabelText('Other application');
  for (const key of ['c', 'Enter', 'Backspace', '7', '"', '?']) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    other.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  }
  expect(display).toHaveValue('12345');
  const edit = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
  display.dispatchEvent(edit);
  expect(edit.defaultPrevented).toBe(false);
  expect(container.querySelector('.calculator')).toBeInTheDocument();
});
