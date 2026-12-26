import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import apps from '../apps.config';
import { copyToClipboard } from '../utils/clipboard';
jest.mock('../utils/clipboard', () => ({ copyToClipboard: jest.fn() }));
import DesktopLabApp from '../components/apps/labs';
import { plans } from '../components/apps/labs/plans';
import { categoriesFor, indexLauncher } from '../components/menu/launcherCatalog';
import { desktopLabs } from '../data/desktopLabs';
import { reviewExamples } from '../data/reviewExamples';

it('gives all sixteen numbered topics an individual searchable activity', () => {
  const catalog = indexLauncher(apps);
  const topics = categoriesFor('all').filter(c => c.id.startsWith('topic-'));
  expect(topics).toHaveLength(16);
  expect(new Set(topics.map(c => c.featured)).size).toBe(16);
  for (const lab of desktopLabs) {
    const topic = topics.find(c => c.id === 'topic-' + lab.topic)!;
    expect(topic.featured).toBe(lab.id);
    expect(catalog.items.filter(topic.matches!)).toContainEqual(expect.objectContaining({ id: lab.id }));
    expect(catalog.search(lab.title)[0].id).toBe(lab.id);
    expect(catalog.search(topic.label).map(item => item.id)).toContain(lab.id);
  }
});

it('identifies the tightest resource, handles zero capacity and recalculates from a preset', () => {
  render(<DesktopLabApp labId="lab-planner" />);
  expect(screen.getByText('3')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Classroom' }));
  expect(screen.getByText('20')).toBeVisible();
  const field = screen.getByRole('spinbutton', { name: 'CPU available (vCPU)' });
  fireEvent.change(field, { target: { value: '1' } });
  expect(screen.getByText('0')).toBeVisible();
  fireEvent.change(field, { target: { value: '' } });
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(screen.queryByText('0')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reset sample' }));
  expect(screen.getByRole('spinbutton', { name: 'CPU available (vCPU)' })).toHaveValue(8);
});

it('copies a current estimate and offers selectable text if clipboard writes fail', async () => {
  const copy = jest.mocked(copyToClipboard);
  copy.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  render(<DesktopLabApp labId="lab-planner" />);
  fireEvent.click(screen.getByText('Copy estimate'));
  expect(await screen.findByText('Copied')).toBeVisible();
  expect(copy).toHaveBeenCalledWith(expect.stringContaining('3 virtual machines fit'));
  fireEvent.click(screen.getByText('Classroom'));
  fireEvent.click(screen.getByText('Copy estimate'));
  expect((await screen.findByLabelText<HTMLTextAreaElement>('Estimate text')).value).toContain('20 virtual machines fit');
});

it('accounts for archive copies, verification time, zero downtime and a depleted budget', () => {
  expect(plans['retention-planner'].evaluate([4, 30, 2, 65, 256]).value).toBe('156');
  expect(plans['restore-planner'].evaluate([60, 1024, 4, 5])).toMatchObject({ value: '5 min', warning: false });
  expect(plans['restore-planner'].evaluate([60, 512, 4, 3]).warning).toBe(true);
  expect(plans['service-budget'].evaluate([100, 30, 0, 0]).measures[0][2]).toBe(0);
  expect(plans['service-budget'].evaluate([99.9, 30, 25, 20])).toMatchObject({ value: '1.8 min', warning: true });
});

it.each(Object.keys(reviewExamples))('reviews all four records in %s and can start again', id => {
  render(<DesktopLabApp labId={id} />);
  reviewExamples[id].forEach((item, i) => {
    expect(screen.getByRole('heading', { name: item.name })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: item.decision === 'accept' ? 'Accept' : 'Flag' }));
    expect(screen.getByText(item.reason)).toBeVisible();
    if (i < 3) fireEvent.click(screen.getByRole('button', { name: /Next case/ }));
  });
  expect(screen.getByText(/4 of 4 decisions/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Reset sample' }));
  expect(screen.getByText('0 / 4')).toBeVisible();
});

it('normalizes inventory sets and can reverse the direction of changes', () => {
  render(<DesktopLabApp labId="inventory-diff" />);
  fireEvent.change(screen.getByLabelText('Previous'), { target: { value: ' A \na\n\n' } });
  fireEvent.change(screen.getByLabelText('Current'), { target: { value: 'A\nB' } });
  expect(screen.getByText('1 added · 0 removed · 1 unchanged')).toBeVisible();
  fireEvent.click(screen.getByText('Swap'));
  expect(screen.getByText('0 added · 1 removed · 1 unchanged')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Ignore case'));
  expect(screen.getByText('1 added · 1 removed · 1 unchanged')).toBeVisible();
});

it('compares only the proposed matrix with the approved sample', () => {
  render(<DesktopLabApp labId="zone-review" />);
  expect(screen.getByText('1 added · 1 removed · 4 unchanged')).toBeVisible();
  fireEvent.click(screen.getByText('Use approved permissions'));
  expect(screen.getByText('0 added · 0 removed · 5 unchanged')).toBeVisible();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Guest → Billing' }));
  expect(screen.getByText('1 added · 0 removed · 5 unchanged')).toBeVisible();
});
