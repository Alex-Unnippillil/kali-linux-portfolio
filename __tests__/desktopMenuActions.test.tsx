import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DesktopMenu from '../components/context-menus/desktop-menu';
import DefaultMenu from '../components/context-menus/default';
import SettingsCenter from '../components/apps/settings/SettingsCenter';
import { SettingsProvider } from '../hooks/useSettings';

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  localStorage.removeItem('draft');
});

function desktopMenu() {
  const props = {
    active: true,
    addNewFolder: jest.fn(),
    openShortcutSelector: jest.fn(),
    openApp: jest.fn(),
    clearSession: jest.fn(),
    setIconSizePreset: jest.fn(),
    iconSizeBucket: 'desktop',
    iconSizePreset: 'medium',
    onClose: jest.fn(),
  };
  render(<DesktopMenu {...props} />);
  return props;
}
const item = (name: string) => screen.getByRole('menuitem', { name });

test('arrows include size choices, skip unavailable commands and Escape closes the menu', async () => {
  const user = userEvent.setup();
  const props = desktopMenu();
  expect(item('New Folder')).toHaveFocus();
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(screen.getByRole('menuitemradio', { name: 'Small Icons' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(props.setIconSizePreset).toHaveBeenCalledWith('small', { bucketId: 'desktop' });
  await user.keyboard('{End}');
  expect(item('Clear Session')).toHaveFocus();
  await user.keyboard('{ArrowUp}');
  expect(item('Settings')).toHaveFocus();
  await user.keyboard('{Home}{Escape}');
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

test('desktop commands open real destinations and protect a cancelled session', () => {
  const props = desktopMenu();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  for (const name of ['Open Files', 'Open Clipboard Manager', 'Open in Terminal', 'Change Background', 'Display Settings', 'Settings']) {
    fireEvent.click(item(name));
  }
  expect(props.openApp.mock.calls).toEqual([
    ['files'], ['clipboard-manager'], ['terminal'],
    ['settings', { section: 'appearance', setting: 'wallpaper' }],
    ['settings', { section: 'display' }],
    ['settings', { section: 'home' }],
  ]);
  fireEvent.click(item('Clear Session'));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(props.clearSession).not.toHaveBeenCalled();
});

test('the default menu leads to a cancellable preferences reset that keeps app data', async () => {
  localStorage.setItem('draft', 'writing');
  const openApp = jest.fn();
  const { unmount } = render(<DefaultMenu active openApp={openApp} />);
  fireEvent.click(item('Reset desktop preferences'));
  expect(openApp).toHaveBeenCalledWith('settings', { section: 'profiles', setting: 'reset' });
  unmount();
  const settings = (context: { section: string; setting?: string }) =>
    <SettingsProvider><SettingsCenter context={context} /></SettingsProvider>;
  const { rerender } = render(settings(openApp.mock.calls[0][1]));
  const button = await screen.findByRole('button', { name: 'Reset preferences…' });
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(button).toHaveFocus());
  fireEvent.click(button);
  const dialog = await screen.findByRole('dialog', { name: 'Reset desktop preferences?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(localStorage.getItem('draft')).toBe('writing');
  rerender(settings({ section: 'display' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Display & accessibility' })).toBeVisible();
  rerender(settings({ section: 'appearance', setting: 'wallpaper' }));
  expect(document.activeElement?.closest('[data-setting="wallpaper"]')).toBeTruthy();
});
