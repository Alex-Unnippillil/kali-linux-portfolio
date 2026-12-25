import { appendTasksCsv, exportTasksCsv } from '../apps/todoist/utils/tasksCsv';

const today = '2026-01-26';
const initial = { Today: [{ id: 1, title: 'Existing' }], Upcoming: [], Someday: [] };

it('preserves group, status, punctuation, quoted newlines and distinct IDs on repeated imports', () => {
  const fields = {
    title: '  Review "June",\r\nJuly  ', section: 'München, DE', priority: 'high',
    completed: true, due: '2028-02-29',
  };
  const csv = exportTasksCsv({ Upcoming: [{ id: 2, ...fields }] });
  const once = appendTasksCsv(initial, csv, today);
  const twice = appendTasksCsv(once, csv, today);
  expect(twice.Today).toEqual(initial.Today);
  expect(initial.Upcoming).toHaveLength(0);
  expect(once.Upcoming).toHaveLength(1);
  expect(twice.Upcoming).toEqual([expect.objectContaining(fields), expect.objectContaining(fields)]);
  expect(twice.Upcoming[0].id).not.toBe(twice.Upcoming[1].id);
});

it('reads legacy columns with BOM and regenerates recurring schedules', () => {
  const legacy = '\uFEFFtitle,due,priority,section,recurring\r\n"Travel",,low,,2 weeks\r\n';
  const tasks = appendTasksCsv(initial, legacy, today);
  expect(tasks.Today[1]).toMatchObject({
    title: 'Travel', due: today, priority: 'low', recurring: '2 weeks', completed: false,
    rrule: expect.stringContaining('INTERVAL=2'),
  });
});

it.each([
  'title\n"missing end', 'title\n"bad"x', 'title,due\nTrip,2027-02-29',
  'title,title\none,two', 'title,priority\nValid,low\nOther', 'title,completed\nFile,maybe',
  'title,recurring\nRead,never', 'title,priority\n,medium',
])('rejects the entire invalid input %j', csv => {
  expect(() => appendTasksCsv(initial, csv, today)).toThrow();
  expect(initial.Today).toEqual([{ id: 1, title: 'Existing' }]);
});
