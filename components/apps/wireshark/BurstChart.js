import React from 'react';

const BurstChart = ({ minutes = [], interval = 60000 }) => {
  if (!minutes.length) return null;
  const max = Math.max(...minutes.map((m) => m.count));
  const avg = minutes.reduce((sum, m) => sum + m.count, 0) / minutes.length;
  return (
    <div
      className="h-24 bg-black flex items-end overflow-x-auto px-2"
      role="img"
      aria-label="Packets by time interval"
    >
      {minutes.map((m) => {
        const height = (m.count / max) * 100;
        const isBurst = m.count > avg * 2;
        return (
          <div
            key={m.minute}
            className={`w-4 shrink-0 mx-1 ${isBurst ? 'bg-red-500' : 'bg-sky-400'}`}
            style={{ height: `${height}%` }}
            title={`${m.minute * interval} ms: ${m.count} packets`}
            aria-label={`${m.minute * interval} ms: ${m.count} packets${isBurst ? ' burst' : ''}`}
          />
        );
      })}
    </div>
  );
};

export default BurstChart;
