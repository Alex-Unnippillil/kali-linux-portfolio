import { fireEvent, render, screen } from '@testing-library/react';
import Lab from '../components/apps/labs';

function open(labId: string) {
  const openApp = jest.fn();
  render(<Lab labId={labId} openApp={openApp} />);
  return openApp;
}
function set(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}

it('builds the publication checklist from current decisions', () => {
  open('exposure-review');
  fireEvent.click(screen.getByText('Flag'));
  fireEvent.click(screen.getByText('Release checklist (1)'));
  fireEvent.click(screen.getByText('Accept'));
  expect(screen.getByText('Release checklist (0)')).toBeVisible();
});
it('compares a larger class without mutating the first estimate', () => {
  open('lab-planner');
  set('Compare seats', '10');
  expect(screen.getByText(/160 GiB disk needed/)).toBeVisible();
  expect(screen.getByText('3')).toBeVisible();
});
it('opens the selected sample with no user data', () => {
  const launch = open('inbox-triage');
  fireEvent.click(screen.getByText('Forwarded event digest'));
  fireEvent.click(screen.getByText(/Open example/));
  expect(launch).toHaveBeenCalledWith('mail-auth', {
    inboxExample: 'forwarded-digest',
    handoff: expect.any(Number),
  });
});
it('handles the overnight maintenance boundary', () => {
  open('process-review');
  fireEvent.click(screen.getByText(/Maintenance calendar/));
  set('Duration in minutes', '41');
  expect(screen.getByText('1 min beyond the window.')).toBeVisible();
  set('Job start', '00:15');
  set('Duration in minutes', '15');
  expect(screen.getByText('Fits the approved window.')).toBeVisible();
});
it('compares startup inventories', () => {
  open('startup-audit');
  fireEvent.click(screen.getByText(/Compare two sign-in/));
  expect(screen.getByText(/2 unchanged · 1 added/)).toBeVisible();
});
it('identifies an excessive grant in the example task', () => {
  open('access-review');
  fireEvent.click(screen.getByText('Compare task permissions'));
  fireEvent.click(screen.getByText('Update events'));
  fireEvent.click(screen.getByText('Read only'));
  expect(screen.getByText(/Extra permission/)).toBeVisible();
});
it.each(['log-coverage', 'traffic-baseline'])('distinguishes missing readings in %s', (id) => {
  open(id);
  fireEvent.click(screen.getByText(/compare Day 2/));
  fireEvent.click(screen.getByRole('radio', { name: /unavailable/ }));
  expect(screen.getByText(/Source unavailable/)).toBeVisible();
  if (id === 'log-coverage') {
    fireEvent.click(screen.getByRole('radio', { name: /Print, 0%/ }));
    expect(screen.getByText('0 events')).toBeVisible();
  }
});
it('rounds the enrollment goal up', () => {
  open('mfa-coverage');
  fireEvent.click(screen.getByRole('radio', { name: /Archive/ }));
  expect(screen.getByText(/0 additional enrollments needed · 3 of 3/)).toBeVisible();
  fireEvent.click(screen.getByRole('radio', { name: /Finance/ }));
  expect(screen.getByText(/1 additional enrollment needed · 23 of 25/)).toBeVisible();
  const target = screen.getByRole('slider', { name: 'Review below' });
  // Finance has 22 of 25 enrolled. The next whole-percent target needs one more person.
  fireEvent.change(target, { target: { value: '88' } });
  expect(screen.getByText(/0 additional enrollments needed · 22 of 25/)).toBeVisible();
  fireEvent.change(target, { target: { value: '89' } });
  expect(screen.getByText(/1 additional enrollment needed · 23 of 25/)).toBeVisible();
});
it('retains source numbers for duplicates across blank lines', () => {
  open('inventory-diff');
  set('Previous', 'e\n\nE');
  expect(screen.getByText('E · lines 1, 3')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Ignore case'));
  expect(screen.queryByText('E · lines 1, 3')).toBeNull();
});
it('explains only the policy differences', () => {
  open('zone-review');
  fireEvent.click(screen.getByText('Use approved permissions'));
  expect(screen.queryByText(/would gain/)).toBeNull();
  fireEvent.click(screen.getByLabelText('Guest → Print'));
  expect(screen.getByText(/would gain/)).toBeVisible();
});
it('deduplicates restore dates and opens the matching calendar', () => {
  const launch = open('retention-planner');
  expect(screen.getByText(/12 distinct dates/)).toBeVisible();
  fireEvent.click(screen.getByText(/Open example/));
  expect(launch).toHaveBeenCalledWith(
    'backup-calendar',
    expect.objectContaining({ retention: { daily: 7, weekly: 4, monthly: 3, anchor: '2026-05-31' } }),
  );
});
it('recognizes an exact transfer limit', () => {
  open('transfer-watch');
  fireEvent.click(screen.getByRole('radio', { name: /Design/ }));
  expect(screen.getByText(/0 MB remaining · 0 MB over/)).toBeVisible();
});
it('includes verification in a one minute shortfall', () => {
  open('restore-planner');
  set('Backup size (GiB)', '60');
  set('Restore rate (MiB/s)', '512');
  set('Verification (min)', '2');
  set('Time objective (min)', '3');
  expect(screen.getByText(/Shortfall · 1 min/)).toBeVisible();
});
it('detects out of order custody events without editing the source', () => {
  open('evidence-log');
  set('Next release', '09:05');
  expect(screen.getByText(/First gap at transfer/)).toBeVisible();
  expect(screen.getByText(/First release at 09:10/)).toBeVisible();
});
it('reflects leap years and manual overrides', () => {
  open('service-budget');
  set('Calendar month', '2024-02');
  expect(screen.getByLabelText('Measurement window (days)')).toHaveValue(29);
  set('Measurement window (days)', '30');
  expect(screen.getByLabelText('Calendar month')).toHaveValue('');
});
