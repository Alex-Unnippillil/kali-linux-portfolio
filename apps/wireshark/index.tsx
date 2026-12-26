import React from 'react';
import WiresharkApp from '../../components/apps/wireshark';

/** Keep the direct route and desktop window on the same offline reader. */
export default function WiresharkPage() {
  return <main style={{ height: '100dvh' }}><WiresharkApp /></main>;
}
