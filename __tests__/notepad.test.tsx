import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Notepad from '../apps/notepad';

const STORAGE_KEY = 'kali-notepad-notes';

describe('Notepad app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('restores existing notes through Strict Mode without overwriting them during mount', () => {
    const note = { id: 'saved', title: 'Previously saved', content: 'Persistent text', createdAt: '', updatedAt: '' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([note]));
    render(<React.StrictMode><Notepad /></React.StrictMode>);
    expect(screen.getByLabelText('Note content')).toHaveValue('Persistent text');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([note]);
  });

  it('leaves unreadable data untouched and warns about unsaved changes', async () => {
    localStorage.setItem(STORAGE_KEY, '{bad');
    const user = userEvent.setup();
    render(<Notepad />);
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/not saved/i);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{bad');
  });

  it('incorporates edits and additions from another tab without losing local changes', () => {
    render(<Notepad />);
    const [original] = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    const other = { ...original, id: 'other', title: 'Trip', content: 'Friday' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([original, other]));
    fireEvent.change(screen.getByLabelText('Note content'), { target: { value: 'Changed here' } });
    expect(screen.getByText('Trip')).toBeVisible();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([
      expect.objectContaining({ content: 'Changed here' }), other,
    ]);
  });

  it('keeps both versions if another tab edited the current note', () => {
    render(<Notepad />);
    const [original] = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    const other = { ...original, content: 'Changed elsewhere' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([other]));
    const editor = screen.getByLabelText('Note content');
    fireEvent.change(editor, { target: { value: 'New' } });
    fireEvent.change(editor, { target: { value: 'New draft' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/separate copy/i);
    expect(editor).toHaveValue('New draft');
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved).toEqual([other, expect.objectContaining({ content: 'New draft' })]);
    expect(saved[1].id).not.toBe(other.id);
    expect(localStorage.getItem('kali-notepad-active-note')).toBe(saved[1].id);
  });

  it('never deletes a newer copy from another tab or revives other deleted notes', () => {
    render(<Notepad />);
    const [original] = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const [, draft] = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    const newer = { ...draft, content: 'Changed elsewhere' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([newer]));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([newer]);
    expect(screen.queryByText(original.title)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Note content')).toHaveValue(newer.content);
  });

  it('reports storage write failures without discarding the editor value', async () => {
    const user = userEvent.setup();
    render(<Notepad />);
    const setter = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('No space', 'QuotaExceededError');
    });
    try {
      await user.clear(screen.getByLabelText('Note content'));
      expect(screen.getByRole('alert')).toHaveTextContent(/not saved/i);
      expect(screen.getByLabelText('Note content')).toHaveValue('');
    } finally {
      setter.mockRestore();
    }
  });

  it('creates a visible note from filtered results and leaves other apps shortcuts alone', async () => {
    const user = userEvent.setup();
    render(<><Notepad /><button>External</button></>);
    const external = screen.getByText('External');
    external.focus();
    await user.keyboard('{Control>}n{/Control}');
    expect(screen.getByLabelText('Note title')).toHaveValue('About Me');
    await user.type(screen.getByLabelText('Search notes'), 'About');
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(screen.getByLabelText('Search notes')).toHaveValue('');
    expect(screen.getByLabelText('Note title')).toHaveValue('Untitled Note');
  });

  it('keeps editing the same result and lets the user undo deletion', () => {
    render(<Notepad />);
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const title = screen.getByLabelText('Note title');
    expect(title).toHaveFocus();
    fireEvent.change(title, { target: { value: 'About Tuesday' } });
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'About' } });
    fireEvent.change(title, { target: { value: 'Draft' } });
    expect(title).toHaveValue('Draft');
    fireEvent.change(screen.getByLabelText('Note content'), { target: { value: 'Keep' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo delete' }));
    expect(title).toHaveValue('Draft');
    expect(screen.getByLabelText('Note content')).toHaveValue('Keep');
    expect(screen.getByRole('button', { name: 'Open note About Me' })).toBeVisible();
  });

  it('loads the default About Me note', () => {
    render(<Notepad />);

    expect(screen.getByDisplayValue('About Me')).toBeInTheDocument();
    expect(
      screen.getByDisplayValue(/Hey there! 👋/i),
    ).toBeInTheDocument();
  });

  it('creates a new note', async () => {
    const user = userEvent.setup();
    render(<Notepad />);

    await user.click(screen.getByRole('button', { name: 'New' }));

    expect(screen.getByDisplayValue('Untitled Note')).toBeInTheDocument();
  });

  it('persists notes to localStorage', async () => {
    const user = userEvent.setup();
    render(<Notepad />);

    const textarea = screen.getByLabelText('Note content');
    await user.clear(textarea);
    await user.type(textarea, 'Remember to check the portfolio apps.');

    await waitFor(() => {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      expect(stored).toContain('Remember to check the portfolio apps.');
    });
  });
});
