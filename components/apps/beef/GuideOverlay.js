import React from 'react';
import SimulationGuide from '../SimulationGuide';

const STORAGE_KEY = 'beefHelpDismissed';

const STEPS = [
  'S1: Refresh to load demo hooks.',
  'S2: Select a hooked browser.',
  'S3: Pick a module from the list.',
  'S4: Run the chosen module.',
  'S5: Review the module output.',
  'S6: Inspect the hook/module graph.',
  'S7: Remember this is a safe demo.',
  'S8: Close the guide and explore.'
];

export default function GuideOverlay({ onClose }) {
  return (
    <SimulationGuide
      title="BeEF Workflow"
      notice="Demo data, no live scanning"
      storageKey={STORAGE_KEY}
      rememberStep
      steps={STEPS}
      onClose={onClose}
    />
  );
}
