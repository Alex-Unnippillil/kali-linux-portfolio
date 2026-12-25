import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UnitConverter from '../components/apps/converter/UnitConverter';
import TemperatureConverter from '../components/apps/converter/TemperatureConverter';
import Base64Converter from '../components/apps/converter/Base64Converter';
import StandaloneConverter from '../apps/converter';

const enter = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

beforeEach(() => localStorage.clear());

it('preserves the edited source and saved units when switching categories', () => {
  render(<UnitConverter />);
  const category = screen.getByLabelText('Category');
  enter(category, 'area');
  const [, from, to] = screen.getAllByRole('combobox');
  enter(from, 'square mile');
  enter(to, 'square foot');
  const [left, right] = screen.getAllByRole('spinbutton');
  enter(right, '1');
  expect(right).toHaveValue(1);
  expect(screen.getByTestId('unit-result')).toHaveTextContent(/ft|square foot/);
  fireEvent.click(screen.getByLabelText('Add favorite'));
  enter(category, 'mass');
  fireEvent.click(screen.getByRole('button', { name: /area: square mile/ }));
  expect(from).toHaveValue('square mile');
  expect(to).toHaveValue('square foot');
  enter(left, '1');
  expect(Number((right as HTMLInputElement).value)).toBeCloseTo(27878400);
  fireEvent.click(screen.getByLabelText('Swap units'));
  expect(left).toHaveValue(27878400);
  expect(right).toHaveValue(1);
});

it('converts Kelvin, handles absolute zero, and preserves the last edited field', () => {
  render(<TemperatureConverter />);
  const [left, right] = screen.getAllByRole('spinbutton');
  enter(screen.getAllByRole('combobox')[1], 'kelvin');
  enter(left, '-274');
  expect(screen.getByRole('alert')).toHaveTextContent('out of range');
  enter(right, '0');
  expect(right).toHaveValue(0);
  expect(left).toHaveValue(-273.15);
  enter(right, '273.15');
  expect(right).toHaveValue(273.15);
  expect(left).toHaveValue(0);
});

it('round-trips UTF-8 text and explains invalid Base64', () => {
  render(<Base64Converter />);
  const [text, encoded] = screen.getAllByRole('textbox');
  enter(text, 'Kali ✨');
  expect(encoded).toHaveValue('S2FsaSDinKg=');
  enter(encoded, '?invalid');
  expect(screen.getByRole('alert')).toBeVisible();
  enter(encoded, 'S2FsaSDinKg=');
  expect(text).toHaveValue('Kali ✨');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('computes physical units and currency using their distinct rate conventions', async () => {
  render(<StandaloneConverter />);
  const [left, right] = screen.getAllByRole('spinbutton');
  await waitFor(() => expect(screen.getAllByRole('option', { name: 'USD' })).toHaveLength(2));
  enter(left, '10');
  expect(right).toHaveValue(9);
  fireEvent.click(screen.getByRole('tab', { name: /length/i }));
  enter(left, '1000');
  expect(right).toHaveValue(1);
  enter(screen.getByLabelText('To unit'), 'centimeter');
  expect(right).toHaveValue(100000);
  fireEvent.click(screen.getByRole('tab', { name: /weight/i }));
  enter(right, '500');
  expect(left).toHaveValue(0.5);
  enter(screen.getByLabelText('From unit'), 'milligram');
  expect(left).toHaveValue(500000);
});
