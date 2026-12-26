import { useEffect, useRef, useState } from 'react';
import ProjectCatalog from '../portfolio/ProjectCatalog';
import ProjectDetails from '../portfolio/ProjectDetails';
import { projects, type Project } from '../../lib/portfolio';
import styles from '../portfolio/portfolio.module.css';
export default function ProjectGallery({ initialProject }: { initialProject?: string }) {
  const [selected, setSelected] = useState<Project | undefined>(() => projects.find((p) => p.slug === initialProject));
  const opener = useRef<HTMLButtonElement | null>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const scrollTop = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasInDetails = useRef(false);
  useEffect(() => { setSelected(projects.find((p) => p.slug === initialProject)); }, [initialProject]);
  useEffect(() => {
    if (!catalog.current) return;
    if (selected) {
      catalog.current.scrollTop = 0;
      wasInDetails.current = true;
    } else if (wasInDetails.current) {
      catalog.current.scrollTop = scrollTop.current;
      (opener.current ?? heading.current)?.focus({ preventScroll: true });
      wasInDetails.current = false;
    }
  }, [selected]);
  const select = (project: Project, button: HTMLButtonElement) => {
    opener.current = button;
    scrollTop.current = catalog.current?.scrollTop ?? 0;
    setSelected(project);
  };
  return <div ref={catalog} className={styles.desktopCatalog}>
    <div hidden={Boolean(selected)}>
      <h1 ref={heading} tabIndex={-1} className={styles.pageTitle}>Projects &amp; engineering labs</h1>
      <p className={styles.pageIntro}>Source-backed projects, architecture notes and clearly labeled forks.</p>
      <ProjectCatalog onSelect={select} />
    </div>
    {selected && <ProjectDetails project={selected} onBack={() => setSelected(undefined)} />}
  </div>;
}
