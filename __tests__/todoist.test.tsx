import { fireEvent, render, screen, within } from '@testing-library/react';
import Todoist from '../components/apps/todoist';
import { parseRecurring } from '../apps/todoist/utils/recurringParser';

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => localStorage.clear());

it('adds to the selected project and keeps that scope in date views', () => {
  localStorage.setItem('portfolio-tasks', JSON.stringify({
    Today: [{ id: 'a', title: 'Other project', due: '2098-09-01' }],
  }));
  render(<Todoist />);
  fireEvent.click(screen.getByRole('button', { name: 'Someday' }));
  change('Quick add', 'Visit library tomorrow');
  fireEvent.submit(screen.getByLabelText('Quick add').closest('form')!);
  change('Task title', 'Renew card');
  change('Due date', '2098-09-02');
  fireEvent.submit(screen.getByLabelText('Task title').closest('form')!);
  const list = screen.getByRole('list', { name: 'Someday' });
  expect(within(list).getByText('Visit library')).toBeVisible();
  expect(within(list).getByText('Renew card')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Due later' }));
  expect(screen.queryByText('Other project')).not.toBeInTheDocument();
  expect(screen.getByText('Renew card')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'All Projects' }));
  expect(screen.getByText('Other project')).toBeVisible();
});

it('removes a task and restores its exact position and completion state on undo', () => {
  const tasks = [{ id: 1, title: 'First', completed: true }, { id: 2, title: 'Second' }];
  localStorage.setItem('portfolio-tasks', JSON.stringify({ Today: tasks }));
  render(<Todoist />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete First' }));
  expect(screen.queryByText('First')).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('portfolio-tasks')!).Today).toEqual([tasks[1]]);
  fireEvent.click(screen.getByRole('button', { name: 'Undo delete' }));
  expect(JSON.parse(localStorage.getItem('portfolio-tasks')!).Today).toEqual(tasks);
  expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
});

it('edits a restored task with numeric id zero and keeps identical IDs in other lists separate', () => {
  localStorage.setItem('portfolio-tasks', JSON.stringify({
    Today: [{ id: 0, title: 'Today task' }], Upcoming: [{ id: 0, title: 'Next task' }],
  }));
  render(<Todoist />);
  const today = screen.getByRole('list', { name: 'Today' });
  fireEvent.click(within(today).getByRole('button', { name: /edit/i }));
  const edit = within(today).getByLabelText('Edit task title');
  expect(screen.getAllByLabelText('Edit task title')).toHaveLength(1);
  fireEvent.change(edit, { target: { value: 'Revised title' } });
  fireEvent.keyDown(edit, { key: 'Enter' });
  expect(screen.getByText('Revised title')).toBeVisible();
  expect(screen.getByText('Next task')).toBeVisible();
  fireEvent.keyDown(within(today).getByRole('listitem'), { key: 'ArrowRight' });
  const upcoming = screen.getByRole('list', { name: 'Upcoming' });
  const boxes = within(upcoming).getAllByRole('checkbox');
  fireEvent.click(boxes[1]);
  expect(boxes[0]).not.toBeChecked();
  expect(boxes[1]).toBeChecked();
});

it('launches, moves, saves and restores a task without stealing keys from another app', () => {
  const { unmount } = render(<><Todoist /><button>Other app</button></>);
  const outside = screen.getByText('Other app');
  outside.focus();
  fireEvent.keyDown(outside, { key: 'q' });
  expect(outside).toHaveFocus();
  const quick = screen.getByLabelText('Quick add');
  fireEvent.change(quick, { target: { value: 'Pay bills tomorrow !1' } });
  fireEvent.submit(quick.closest('form')!);
  fireEvent.keyDown(screen.getByRole('listitem'), { key: 'ArrowRight' });
  const upcoming = screen.getByRole('list', { name: 'Upcoming' });
  expect(within(upcoming).queryByRole('heading')).toBeNull();
  expect(within(upcoming).getByText('Pay bills')).toBeVisible();
  fireEvent.click(within(upcoming).getByRole('checkbox'));
  unmount();
  render(<Todoist />);
  expect(within(screen.getByRole('list', { name: 'Upcoming' })).getByRole('checkbox')).toBeChecked();
});

it('advances recurring tasks beyond the current due date on every completion', () => {
  render(<Todoist />);
  change('Task title', 'Wash towels');
  change('Due date', '2026-03-09');
  change('Recurring schedule', 'every 2 weeks');
  fireEvent.submit(screen.getByLabelText('Task title').closest('form')!);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByText('2026-03-23')).toBeVisible();
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByText('2026-04-06')).toBeVisible();
});

it('rejects invalid schedules and preserves the interval in weekday previews', () => {
  for (const text of ['every 0 weeks', 'every -1 month', 'every 2.5 days', 'every nonsense']) {
    expect(parseRecurring(text)).toBeNull();
  }
  const rule = parseRecurring('every 2 mon', new Date('2026-03-09'));
  expect(rule?.preview.map(d => d.toISOString().slice(0, 10))).toEqual([
    '2026-03-09', '2026-03-23', '2026-04-06', '2026-04-20', '2026-05-04',
  ]);
});

it('preserves unreadable task storage and reports unsaved changes', () => {
  localStorage.setItem('portfolio-tasks', '{"Today":false}');
  render(<Todoist />);
  expect(screen.getByRole('alert')).toHaveTextContent(/saved tasks/i);
  change('Quick add', 'Temporary');
  fireEvent.submit(screen.getByLabelText('Quick add').closest('form')!);
  expect(localStorage.getItem('portfolio-tasks')).toBe('{"Today":false}');
  expect(screen.getByText('Temporary')).toBeInTheDocument();
});

it('names the project controls and exposes task priorities without relying on color', () => {
  localStorage.setItem('portfolio-tasks', JSON.stringify({
    Today: [{ id: '1', title: 'Plan', priority: 'high' }, { id: '2', title: 'Imported' }],
  }));
  render(<Todoist />);
  const projects = screen.getByRole('group', { name: 'Projects' });
  expect(within(projects).getByRole('button', { name: 'All Projects' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('img', { name: 'High priority' })).toHaveTextContent('H');
  expect(screen.getByRole('img', { name: 'Medium priority' })).toHaveTextContent('M');
});
