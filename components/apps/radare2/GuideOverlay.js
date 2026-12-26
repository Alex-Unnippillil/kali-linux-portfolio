import React from 'react';
import SimulationGuide from '../SimulationGuide';

const STORAGE_KEY = 'r2HelpDismissed';

const STEPS = [
  'S1: This is a simulated Radare2 workspace. All data is local and deterministic.',
  'S2: Use the Disassembly tab to browse instructions and set bookmarks.',
  'S3: Open Hex to edit bytes inline and track patches in the ledger.',
  'S4: Explore Strings and Xrefs to jump between addresses.',
  'S5: Record notes for later review in the Notes tab.',
];

export default function GuideOverlay({ onClose }) {
  return (
    <SimulationGuide
      title="Radare2 Tutorial"
      notice="Simulation only. No real binaries."
      storageKey={STORAGE_KEY}
      steps={STEPS}
      onClose={onClose}
    />
  );
}
