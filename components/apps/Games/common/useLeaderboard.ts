import { useCallback, useEffect, useState } from 'react';

export interface ScoreEntry {
  name: string;
  score: number;
  date: number;
}

const prefix = 'leaderboard:';

const temporary = 'Permanent storage unavailable. Scores saved for this tab only.';

function read(raw: string | null, size: number): ScoreEntry[] {
  const data: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(data)) throw new Error('Invalid leaderboard');
  return data.filter((entry) => entry && typeof entry.name === 'string'
    && Number.isFinite(entry.score) && Number.isFinite(entry.date)).slice(0, size);
}

/** Keep scores in this tab if permanent browser storage is blocked or full. */
export default function useLeaderboard(gameId: string, size = 10) {
  const key = `${prefix}${gameId}`;
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [storageNotice, setStorageNotice] = useState('');

  useEffect(() => {
    try {
      const fallback = sessionStorage.getItem(key);
      if (fallback) {
        setScores(read(fallback, size));
        setStorageNotice(temporary);
        return;
      }
    } catch { /* Permanent storage may still work. */ }
    try {
      setScores(read(localStorage.getItem(key), size));
      setStorageNotice('');
    } catch {
      setScores([]);
      setStorageNotice('Saved scores could not be read.');
    }
  }, [key, size]);

  const addScore = useCallback(
    (name: string, score: number) => {
      const next = [...scores, { name, score, date: Date.now() }]
        .sort((a, b) => b.score - a.score)
        .slice(0, size);
      setScores(next);
      const value = JSON.stringify(next);
      try {
        localStorage.setItem(key, value);
        setStorageNotice('');
        try { sessionStorage.removeItem(key); } catch { /* No backup needed. */ }
      } catch {
        try {
          sessionStorage.setItem(key, value);
          setStorageNotice(temporary);
        } catch {
          setStorageNotice('Could not save scores. They will be lost when this game closes.');
        }
      }
    },
    [scores, key, size],
  );

  return { scores, addScore, storageNotice };
}
