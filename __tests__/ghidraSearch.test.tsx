import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Ghidra from '../components/apps/ghidra';

it('clears just the selected empty search without changing the active example or notes', () => {
  render(<Ghidra />);
  const symbols = screen.getByLabelText('Search symbols');
  const strings = screen.getByLabelText('Search strings');
  const heading = screen.getAllByText(/^Notes for /)[0].textContent;
  fireEvent.change(screen.getByLabelText('Function notes'), { target: { value: 'Example note' } });
  for (const field of [symbols, strings]) fireEvent.change(field, { target: { value: 'absent result' } });
  expect(screen.getByText('No matching strings.')).toBeVisible();
  fireEvent.click(screen.getByText('Clear string search'));
  expect(strings).toHaveFocus();
  expect(strings).toHaveValue('');
  expect(screen.getByText('No matching symbols.')).toBeVisible();
  fireEvent.click(screen.getByText('Clear symbol search'));
  expect(symbols).toHaveFocus();
  expect(screen.getByText(heading!)).toBeVisible();
  expect(screen.getByLabelText('Function notes')).toHaveValue('Example note');
});
