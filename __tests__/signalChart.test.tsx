import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignalChart from '../components/apps/labs/SignalChart';

const detail = () => within(screen.getByRole('region', { name: 'Selected sample' }));

it.each([
  ['log-coverage', 'Storage', '6,120 events', '7,200 events', '6,840 events', 85, 'below'],
  ['mfa-coverage', 'Retail', '24 people', '30 people', '27 people', 80, 'below'],
  ['traffic-baseline', '09:00', '936 connections', '600 connections', '750 connections', 156, 'above'],
  ['transfer-watch', 'Archive', '2,280 MB', '1,600 MB', '1,600 MB', 142.5, 'above'],
] as const)('shows measured counts, reference and review level for %s', (id, name, observed, reference, boundary, rate, direction) => {
  render(<SignalChart id={id} />);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(screen.getByText('2 to review')).toBeVisible();
  expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName(new RegExp('^' + name));
  expect(detail().getByRole('heading')).toHaveTextContent(name);
  expect(detail().getByText(rate + '%')).toBeVisible();
  const counts = detail().getAllByRole('definition').map(item => item.textContent);
  expect(counts).toEqual([observed, reference, boundary]);
  expect(detail().getByRole('status')).toHaveTextContent(direction);
  const slider = screen.getByRole('slider', { name: 'Review ' + direction });
  fireEvent.change(slider, { target: { value: direction === 'below' ? 0 : 200 } });
  expect(screen.getByText('0 to review')).toBeVisible();
  expect(detail().getByRole('heading')).toHaveTextContent(name);
  expect(detail().getByText(direction === 'below' ? 'Meets target' : 'Within threshold')).toBeVisible();
});

it('selects a team by click and rounds an enrollment target up to the next whole person', async () => {
  const user = userEvent.setup();
  render(<SignalChart id="mfa-coverage" />);
  await user.click(screen.getByRole('radio', { name: /^Finance/ }));
  expect(detail().getByText('23 people')).toBeVisible();
  expect(detail().getByRole('status')).toHaveTextContent('1 person below');
  expect(detail().getByText(/pending invitations/)).toBeVisible();
  fireEvent.change(screen.getByRole('slider'), { target: { value: 88 } });
  expect(screen.getByText('1 to review')).toBeVisible();
  expect(detail().getByRole('status')).toHaveTextContent('Exactly at the threshold');
  expect(detail().getByText('Meets target')).toBeVisible();
});

it('uses one tab stop for all bars, wraps arrow navigation and keeps equality in range', async () => {
  const user = userEvent.setup();
  render(<SignalChart id="traffic-baseline" />);
  await user.tab();
  expect(screen.getByRole('radio', { name: /^09:00/ })).toHaveFocus();
  await user.keyboard('{Home}{ArrowUp}');
  const noon = screen.getByRole('radio', { name: /^12:00/ });
  expect(noon).toHaveFocus();
  expect(noon).toBeChecked();
  expect(detail().getByText('Within threshold')).toBeVisible();
  expect(detail().getByRole('status')).toHaveTextContent('Exactly at the threshold');
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('radio', { name: /^08:00/ })).toHaveFocus();
  await user.keyboard('{End}{ArrowLeft}');
  expect(screen.getByRole('radio', { name: /^11:00/ })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('slider')).toHaveFocus();
});

it('compares outbound volume with the selected percentage of the original departmental limit', () => {
  render(<SignalChart id="transfer-watch" />);
  fireEvent.click(screen.getByRole('radio', { name: /^Records/ }));
  fireEvent.change(screen.getByRole('slider'), { target: { value: 90 } });
  expect(detail().getByText('1,200 MB')).toBeVisible();
  expect(detail().getByText('1,080 MB')).toBeVisible();
  expect(detail().getByRole('status')).toHaveTextContent('300 MB above');
  expect(screen.getByText('3 to review')).toBeVisible();
});
