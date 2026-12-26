import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Radare2 from '../components/apps/radare2';
import CoreRadare2 from '../components/apps/radare2/index.js';
import sample from '../apps/radare2/sample.json';

describe('Radare2 tutorial', () => {
  beforeEach(() => {
    window.localStorage.setItem('r2HelpDismissed', 'true');
  });

  it('settles when the workspace opens without initial data', () => {
    let commits = 0;
    const countCommits = () => {
      commits += 1;
      // Abort a render loop before React repeatedly logs maximum-depth errors.
      if (commits > 10) throw new Error('Empty workspace did not settle');
    };
    render(
      <React.Profiler id="empty-workspace" onRender={countCommits}>
        <CoreRadare2 />
      </React.Profiler>,
    );
    expect(screen.getByRole('heading', { name: 'Radare2 Workspace' })).toBeVisible();
    expect(commits).toBeGreaterThan(0);
  });

  it('opens tutorial from help menu', () => {
    render(<Radare2 initialData={sample} />);
    expect(screen.queryByText('Radare2 Tutorial')).toBeNull();
    fireEvent.click(screen.getByText('Help'));
    expect(screen.getByText('Radare2 Tutorial')).toBeInTheDocument();
  });

  it('persists dont show again selection', () => {
    render(<Radare2 initialData={sample} />);
    fireEvent.click(screen.getByText('Help'));

    const checkbox = screen.getByRole('checkbox', { name: /don't show again/i });
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(window.localStorage.getItem('r2HelpDismissed')).toBe('true');
  });
});
