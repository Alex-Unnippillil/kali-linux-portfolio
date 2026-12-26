'use client';

import React, { useRef, useState } from 'react';
import TabbedWindow, { TabDefinition } from '../../../components/ui/TabbedWindow';
import Terminal, { TerminalProps } from '..';

const TerminalTabs: React.FC<TerminalProps> = ({ openApp }) => {
  const nextSession = useRef(2);

  const createTab = (number: number): TabDefinition => {
    const id = `terminal-${number}`;
    const label = `Session ${number}`;
    return {
      id,
      title: label,
      content: <Terminal openApp={openApp} sessionName={label} />,
    };
  };

  const [initialTabs] = useState(() => [createTab(1)]);

  return (
    <TabbedWindow
      className="h-full w-full [&>div:first-child]:pr-12"
      initialTabs={initialTabs}
      onNewTab={() => createTab(nextSession.current++)}
    />
  );
};

export default TerminalTabs;
