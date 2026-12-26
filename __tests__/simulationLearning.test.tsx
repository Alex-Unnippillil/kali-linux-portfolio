import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Beef from '../components/apps/beef';
import Ettercap from '../components/apps/ettercap';
import BleSensor from '../components/apps/ble-sensor';
import Hashcat from '../components/apps/hashcat';
import John from '../components/apps/john';
import MsfPost from '../components/apps/msf-post';
import NmapNse from '../components/apps/nmap-nse';
import Reaver from '../components/apps/reaver';
import { saveProfile } from '../utils/bleProfiles';

jest.mock('../utils/bleProfiles', () => ({
  loadProfiles: jest.fn().mockResolvedValue([{ name: 'Class display', deviceId: 'local', services: [] }]),
  saveProfile: jest.fn(),
}));

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));

beforeEach(() => localStorage.clear());
afterEach(() => jest.restoreAllMocks());

it('offers a local checkpoint in BeEF and clears it when restarted', () => {
  const app = render(<Beef />);
  click('Next');
  click('Next');
  click('Next');
  app.unmount();
  render(<Beef />);
  click('Resume');
  expect(screen.getByLabelText('Lesson progress')).toHaveAttribute('value', '4');
  click('Close');
  click('Guide');
  click('Restart');
  expect(screen.getByLabelText('Lesson progress')).toHaveAttribute('value', '1');
  click('Close');
  click('Guide');
  expect(screen.queryByText('Resume')).toBeNull();
});

it('announces a single before and after description for each keyboard transition', async () => {
  const user = userEvent.setup();
  render(<Ettercap />);
  const summary = screen.getByText(/Step 1 of 3 · Normal Operation/);
  expect(summary).toHaveAttribute('role', 'status');
  button('Next Step').focus();
  await user.keyboard('{Enter}');
  expect(summary).toHaveTextContent(/Step 2 of 3 .*direct connection becomes an indirect route/);
  await user.keyboard(' ');
  expect(summary).toHaveTextContent(/Step 3 of 3 .*link to the gateway turns red/);
  expect(screen.queryByText(/direct connection becomes/)).toBeNull();
});

it('keeps offline readings separate from saved profiles without Bluetooth support', async () => {
  render(<BleSensor />);
  expect(button('Scan for Devices')).toBeDisabled();
  fireEvent.click(await screen.findByRole('button', { name: 'Load' }));
  fireEvent.click(screen.getByText('Offline sample profile'));
  expect(screen.getByText('21.5 °C')).toBeVisible();
  expect(screen.getByLabelText('Rename profile Class display')).toHaveValue('Class display');
  expect(screen.getByText(/Connected to: Class display/)).toBeVisible();
  expect(saveProfile).not.toHaveBeenCalled();
});

it('labels the sample charts even after collapsing the learning notes', () => {
  render(<Hashcat />);
  click('About this tool');
  click('Hide');
  expect(screen.queryByText('Learning notes')).toBeNull();
  expect(screen.getByText(/Simulated GPU usage/)).toBeVisible();
  expect(screen.getByRole('progressbar', { name: 'Simulated lesson progress' })).toHaveTextContent('Simulated progress');
});

it('retains the mock transcript and results filter after consulting the glossary', async () => {
  render(<John />);
  click('Load scenario');
  const transcript = screen.getByLabelText('John output');
  const text = transcript.textContent;
  expect(text).toBeTruthy();
  const file = new File(['one:sample\ntwo:illustration'], 'examples.txt');
  fireEvent.change(screen.getByLabelText('Potfile'), { target: { files: [file] } });
  const filter = await screen.findByLabelText('Filter potfile entries');
  fireEvent.change(filter, { target: { value: 'one' } });
  const glossary = screen.getByText('Results glossary');
  fireEvent.click(glossary);
  expect(screen.getByText('Saved results (potfile)')).toBeVisible();
  fireEvent.keyDown(glossary, { key: 'Escape' });
  expect(glossary.parentNode).not.toHaveAttribute('open');
  expect(filter).toHaveValue('one');
  expect(transcript.textContent).toBe(text);
});

it('aligns the highlighted checklist item with the manual narration', () => {
  const { container } = render(<MsfPost />);
  expect(button('Previous')).toBeDisabled();
  click('Next');
  click('Next');
  expect(screen.getByText(/Stage 3 of 4/)).toHaveTextContent('configuration changes');
  click('Previous');
  const current = container.querySelectorAll('li[aria-current="step"]');
  expect(current).toHaveLength(1);
  expect(screen.getByText(/Stage 2 of 4/)).toHaveTextContent(current[0].textContent!);
  expect(screen.getByText(/Stage 2 of 4/)).toHaveTextContent('authorized');
});

it('reviews and resets all three sample glossary phases independently of the selected script', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(async () => ({ json: async () => ({ hosts: [] }) } as Response));
  const user = userEvent.setup();
  render(<NmapNse />);
  await user.click(button('Load Scenario'));
  const first = screen.getByText(/Phase 1 of 3/).textContent;
  click('Step');
  expect(screen.getByText(/Phase 2 of 3/)).toHaveTextContent('whole device');
  click('Step');
  expect(screen.getByText(/Phase 3 of 3/)).toHaveTextContent('one service');
  expect(button('Step')).toBeDisabled();
  click('Reset');
  expect(screen.getByText(/Phase 1 of 3/).textContent).toBe(first);
});

it('closes the second handshake definition on Escape without advancing', async () => {
  const user = userEvent.setup();
  render(<Reaver />);
  click('Next');
  const glossary = screen.getByText('Glossary · Supplicant');
  await user.click(glossary);
  expect(screen.getByText(/The client requesting access/)).toBeVisible();
  await user.keyboard('{Escape}');
  expect(glossary.parentNode).not.toHaveAttribute('open');
  expect(glossary).toHaveFocus();
  expect(screen.getByLabelText('Lesson progress')).toHaveAttribute('value', '2');
});
