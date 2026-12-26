import { fireEvent, render, screen } from '@testing-library/react';
import EvidenceVault from '../components/apps/evidence-vault';

const button = (name: string) => screen.getByRole('button', { name });
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('keeps cancelled drafts out of the vault and returns focus to the originating control', () => {
  render(<EvidenceVault />);
  fireEvent.click(button('Add Note'));
  fill('Note title', '   ');
  expect(button('Save note')).toBeDisabled();
  fill('Note title', 'Discard me');
  fireEvent.click(button('Cancel'));
  expect(screen.queryByText('Discard me')).toBeNull();
  expect(button('Add Note')).toHaveFocus();
});

it('deduplicates hierarchical tags and handles names inherited from Object', () => {
  render(<EvidenceVault />);
  fireEvent.click(button('Add Note'));
  fill('Note title', 'First');
  fill('Tags', 'case / constructor, case/constructor, __proto__');
  fireEvent.click(button('Save note'));
  fireEvent.click(button('Add Note'));
  fill('Note title', 'Second');
  fill('Tags', 'case/photos');
  fireEvent.click(button('Save note'));
  fireEvent.click(button('__proto__'));
  expect(screen.getByRole('heading', { name: 'First' })).toBeVisible();
  expect(screen.queryByText('Second')).toBeNull();
  fireEvent.click(screen.getByText('case'));
  fireEvent.click(button('constructor'));
  expect(screen.getByText('case / constructor · 1 item')).toBeVisible();
  expect(screen.getAllByRole('heading', { name: 'First' })).toHaveLength(1);
  fireEvent.click(button('photos'));
  expect(screen.getByText('case / photos · 1 item')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Second' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'First' })).toBeNull();
  fireEvent.click(button('All Items'));
  expect(screen.getByText('All Items · 2 items')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Second' })).toBeVisible();
});

it('does not create a download until confirmed and releases it on close', () => {
  const create = jest.fn(() => 'blob:training');
  const revoke = jest.fn();
  const previous = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
  try {
    const { unmount } = render(<EvidenceVault />);
    const file = new File(['Test'], 'entry.txt', { type: 'text/plain' });
    const choose = () => fireEvent.change(screen.getByLabelText('Select file'), { target: { files: [file] } });
    choose();
    fireEvent.click(button('Cancel'));
    expect(create).not.toHaveBeenCalled();
    choose();
    fireEvent.click(button('Save file'));
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'entry.txt');
    expect(revoke).not.toHaveBeenCalled();
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:training');
  } finally {
    URL.createObjectURL = previous.create;
    URL.revokeObjectURL = previous.revoke;
  }
});
