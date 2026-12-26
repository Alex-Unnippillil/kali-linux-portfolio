import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Calculator from '../apps/calculator';
import { validateFormula } from '../apps/calculator/formulas';
import { evaluate, setProgrammerMode } from '../apps/calculator/main';
import Converter from '../components/apps/converter';
import WeatherApp from '../apps/weather';
import WeatherWidget from '../apps/weather_widget';

const fill = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => localStorage.clear());
afterEach(() => setProgrammerMode(false));

it('keeps the last answer when validating a saved formula', () => {
  evaluate('3+5');
  expect(validateFormula('5*6')).toBe(true);
  expect(evaluate('ans')).toBe('8');
});

it('recovers from invalid Store input and saves decimal values when the display uses hex', async () => {
  const { container } = render(<Calculator />);
  await waitFor(() => expect(container.querySelector('.calculator')).toHaveAttribute('data-ready', 'true'));
  fill('variable name', 'total');
  fill('Calculator display', '3+');
  click('Store');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByLabelText('variable name')).toHaveValue('total');
  click('toggle programmer mode');
  fill('Number base', '16');
  fill('Calculator display', 'AB');
  click('Store');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('171')).toBeVisible();
  fill('Calculator display', 'total+1');
  click('equals');
  expect(screen.getByLabelText('Calculator display')).toHaveValue('AC');
});

it('preserves conversion inputs through a tab switch and an empty search', () => {
  localStorage.setItem('converter-tab-search', JSON.stringify({ bad: 1 }));
  render(<Converter />);
  fill('Value in meter', '1250');
  fireEvent.click(screen.getByRole('tab', { name: 'Temperature' }));
  fill('Search converter tools', 'no result');
  click('Show all tools');
  fireEvent.click(screen.getByRole('tab', { name: 'Unit' }));
  expect(screen.getByLabelText('Value in meter')).toHaveValue(1250);
  expect(screen.getByLabelText('Value in kilometer')).toHaveValue(1.25);
});

it('rejects malformed and out-of-range coordinates and accepts boundary values', async () => {
  render(<WeatherApp />);
  click('Advanced');
  fill('City name', 'Test location');
  fill('Longitude', '180');
  for (const value of ['1abc', '91', '']) {
    fill('Latitude', value);
    click('Add');
    expect(screen.getByRole('alert')).toHaveTextContent('latitude');
    expect(screen.queryByText('Test location')).toBeNull();
  }
  fill('Latitude', '-90');
  click('Add');
  expect(screen.getByText('Test location')).toBeVisible();
  await screen.findByText('Network access is disabled in Settings.');
});

it('respects a pin matching the widget default over a newer unpinned search', async () => {
  localStorage.setItem('pinnedCity', 'London, United Kingdom');
  localStorage.setItem('lastCity', 'Tokyo');
  render(<WeatherWidget />);
  await screen.findByText(/Network access is disabled in Settings/);
  expect(screen.getByLabelText('Search city')).toHaveValue('London, United Kingdom');
  fill('Search city', ' ');
  expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
});
