import { useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';
import styles from './portfolio.module.css';

/** Copy the canonical public project page, independent of desktop filters. */
export default function CopyProjectLink({ slug }: { slug: string }) {
  const [notice, setNotice] = useState('');
  const copy = async () => {
    const url = new URL('/projects/' + encodeURIComponent(slug), window.location.origin);
    const copied = await copyToClipboard(url.href);
    setNotice(copied ? 'Project link copied.' : 'Copy this link manually — ' + url.href);
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <button type="button" className={styles.secondary} onClick={copy}>Copy project link</button>
      <span role="status" className="select-text break-all text-sm">{notice}</span>
    </div>
  );
}
