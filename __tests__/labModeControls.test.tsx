import { fireEvent, render, screen } from '@testing-library/react';
import LabMode from '../components/LabMode';

afterEach(() => localStorage.clear());

it('honors a disabled persistence preference even when the stored choice is stale', () => {
  localStorage.setItem('lab-mode:persist', 'false');
  localStorage.setItem('lab-mode', 'true');
  render(<LabMode>Local sample</LabMode>);
  expect(screen.queryByText('Local sample')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
  expect(screen.getByText('Local sample')).toBeVisible();
  expect(localStorage.getItem('lab-mode')).toBeNull();
});

it('clears all three lab preferences, including auto-enable, without clearing unrelated data', () => {
  localStorage.setItem('lab-mode:auto', 'true');
  localStorage.setItem('lab-mode:persist', 'false');
  localStorage.setItem('other', 'saved');
  render(<LabMode>Local sample</LabMode>);
  expect(screen.getByText('Local sample')).toBeVisible();
  fireEvent.click(screen.getByText('Advanced options'));
  fireEvent.click(screen.getByRole('button', { name: 'Reset saved state' }));
  expect(screen.queryByText('Local sample')).toBeNull();
  expect(screen.getByLabelText('Remember Lab Mode choice')).toBeChecked();
  expect(screen.getByLabelText('Auto-enable Lab Mode on open')).not.toBeChecked();
  expect(localStorage.getItem('lab-mode:auto')).toBeNull();
  expect(localStorage.getItem('lab-mode:persist')).toBeNull();
  expect(localStorage.getItem('other')).toBe('saved');
});
