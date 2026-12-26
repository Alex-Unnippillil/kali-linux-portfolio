import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Firefox from '../components/apps/firefox';

describe('Firefox app', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders offline icons and scopes the address shortcut to this app', () => {
    const { container } = render(<><Firefox /><button>Other app</button></>);
    expect(container.querySelector('img[src*="duckduckgo"]')).toBeNull();
    const outside = screen.getByText('Other app');
    outside.focus();
    fireEvent.keyDown(outside, { key: 'l', ctrlKey: true });
    expect(outside).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Go' }), { key: 'l', ctrlKey: true });
    expect(screen.getByLabelText('Address')).toHaveFocus();
  });

  it('renders the default address with a simulation fallback', () => {
    render(<Firefox />);
    const input = screen.getByLabelText('Address');
    expect(input).toHaveValue('https://www.kali.org/docs/');
    expect(screen.getByRole('heading', { name: 'Kali Linux Documentation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open kali.org\/docs/i })).toHaveAttribute(
      'href',
      'https://www.kali.org/docs/'
    );
  });

  it('discards forward history after branching and remounts a repeated preview', () => {
    const { container } = render(<Firefox />);
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    click('Kali NetHunter');
    click('Go back');
    expect(screen.getByRole('heading', { name: 'Kali Linux Documentation' })).toBeInTheDocument();
    click('Go forward');
    expect(screen.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeInTheDocument();
    click('Go back');
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'example.com' } });
    click('Go');
    const previous = container.querySelector('iframe');
    expect(previous).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go forward' })).toBeDisabled();
    click('Go');
    expect(container.querySelector('iframe')).not.toBe(previous);
  });

  it('navigates to entered urls', async () => {
    const user = userEvent.setup();
    render(<Firefox />);
    const input = screen.getByLabelText('Address');
    await user.clear(input);
    await user.type(input, 'developer.mozilla.org');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    const frame = await screen.findByTitle('Firefox');
    expect(frame).toHaveAttribute('src', 'https://developer.mozilla.org/');
    expect(localStorage.getItem('firefox:last-url')).toBe('https://developer.mozilla.org/');
  });

  it('opens bookmarks when clicked and shows their simulations', async () => {
    const user = userEvent.setup();
    render(<Firefox />);
    const bookmark = await screen.findByRole('button', { name: 'Kali NetHunter' });
    await user.click(bookmark);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeInTheDocument()
    );
    expect(localStorage.getItem('firefox:last-url')).toBe('https://www.kali.org/get-kali/#kali-platforms');
  });

  it('shows a sandboxed fallback card for live sites', async () => {
    const user = userEvent.setup();
    render(<Firefox />);
    const input = screen.getByLabelText('Address');
    await user.clear(input);
    await user.type(input, 'example.com');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(await screen.findByRole('heading', { name: 'Sandboxed live preview' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /offsec/i })[0]).toHaveAttribute('target', '_blank');
  });

  it('quick fills the address bar from favicon shortcuts', async () => {
    const user = userEvent.setup();
    render(<Firefox />);
    const quickFill = await screen.findByRole('button', { name: /fill address with offsec/i });
    await user.click(quickFill);
    const input = screen.getByLabelText('Address');
    expect(input).toHaveValue('https://www.offsec.com/?utm_source=kali&utm_medium=os&utm_campaign=firefox');
    expect(localStorage.getItem('firefox:last-url')).toBeNull();
  });
});
