import userEvent from '@testing-library/user-event';
import TrainingConsole from '../components/apps/mimikatz';
import OfflineLesson from '../components/apps/mimikatz/offline';
import Volatility from '../components/apps/volatility';
import Radare2 from '../components/apps/radare2';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('uses the masked display text for both line copy and the demo download', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const previous = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const create = jest.fn((_blob: Blob) => 'blob:training');
  URL.createObjectURL = create;
  URL.revokeObjectURL = jest.fn();
  const link = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    const { container } = render(<TrainingConsole />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tokens' }));
    const lines = Array.from(container.querySelectorAll('[id^="tokens-line-"]'), node => node.textContent);
    const index = lines.findIndex(line => line?.includes('********'));
    expect(index).toBeGreaterThanOrEqual(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Copy line' })[index]);
    expect(writeText).toHaveBeenCalledWith(lines[index]);
    click('Export');
    const result = await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(create.mock.calls[0][0]);
    });
    expect(result).toBe(lines.join('\n'));
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
    URL.createObjectURL = previous.create;
    URL.revokeObjectURL = previous.revoke;
    link.mockRestore();
  }
});

it('resets the packaged lesson and ignores an unfinished local read after reset', async () => {
  render(<OfflineLesson />);
  click(/Load Training Workstation Snapshot/);
  expect(screen.getByTestId('credential-user-0')).toBeVisible();
  click('Reset lesson');
  expect(screen.queryByTestId('credential-user-0')).toBeNull();
  expect(screen.queryByText('Investigation flow')).toBeNull();
  let finish: (value: string) => void = () => {};
  const pending = new Promise<string>(resolve => { finish = resolve; });
  fireEvent.change(screen.getByLabelText('Upload sanitized dump'), { target: { files: [{ text: () => pending }] } });
  click('Reset lesson');
  finish('Empty sample');
  await pending;
  expect(screen.queryByText(/No credentials found/)).toBeNull();
});

it('restores focus to the same tree and table trigger after explaining a finding', async () => {
  const user = userEvent.setup();
  render(<Volatility />);
  const explain = async (trigger: HTMLElement) => {
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'Explain this finding' })).toHaveFocus();
    await user.tab();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  };
  await explain(button(/System \(4\)/));
  click('pslist');
  await explain(button(/^Explain this finding, row 2,/));
});

it('retains notes and bookmarks with a visible warning when local saves are blocked', async () => {
  localStorage.setItem('r2HelpDismissed', 'true');
  const set = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('Unavailable'); });
  try {
    render(<Radare2 />);
    const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
    tab('Disassembly');
    click('Bookmark address 0x1000');
    expect(screen.getByRole('alert')).toHaveTextContent('Unsaved bookmarks');
    fireEvent.click(screen.getByText('push rbp'));
    tab('Notes');
    change(/Add note for/, 'Local annotation');
    click('Save Note');
    expect(screen.getByRole('alert')).toHaveTextContent('Unsaved notes and bookmarks');
    await waitFor(() => expect(screen.getByText(/Local annotation/)).toBeVisible());
    tab('Disassembly');
    expect(button('Remove bookmark 0x1000')).toBeVisible();
  } finally {
    set.mockRestore();
  }
});
