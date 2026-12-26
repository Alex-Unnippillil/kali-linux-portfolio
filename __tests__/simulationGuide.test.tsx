import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import SimulationGuide from '../components/apps/SimulationGuide';

function SampleLesson() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Show lesson</button>
      {open && <SimulationGuide title="Review" notice="Demo" steps={['First', 'Last']}
        storageKey="test-preference" onClose={() => setOpen(false)} />}
    </div>
  );
}

it('keeps keyboard focus inside the lesson when the first or last step disables a button', () => {
  render(<SampleLesson />);
  const launcher = screen.getByRole('button', { name: 'Show lesson' });
  launcher.focus();
  fireEvent.click(launcher);
  const dialog = screen.getByRole('dialog', { name: 'Review' });
  expect(dialog).toHaveFocus();
  const key = (key: string, shiftKey = false) => fireEvent.keyDown(dialog, { key, shiftKey });
  key('Tab');
  expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  key('ArrowRight');
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '2');
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  screen.getByRole('button', { name: 'Prev' }).focus();
  key('Tab', true);
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  key('Tab');
  expect(screen.getByRole('button', { name: 'Prev' })).toHaveFocus();
  key('Escape');
  expect(launcher).toHaveFocus();
  expect(localStorage.getItem('test-preference')).toBeNull();
});
