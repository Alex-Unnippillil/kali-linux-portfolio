"use client";

import React, { useState, type KeyboardEvent } from "react";
import Image from "next/image";
import PanelPopup from "./PanelPopup";
import styles from "./WorkspaceSwitcher.module.css";

export interface WorkspaceWindow {
  id: string;
  title: string;
  icon: string;
  isMinimized?: boolean;
  isFocused?: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface WorkspaceSummary {
  id: number;
  label: string;
  openWindows: number;
  windows?: WorkspaceWindow[];
}

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceSummary[];
  activeWorkspace: number;
  isOpen: boolean;
  onToggle: (open: boolean) => void;
  onSelect: (workspaceId: number) => void;
}

function workspaceName(workspace: WorkspaceSummary) {
  const count = workspace.openWindows;
  return count ? `${workspace.label}, ${count} window${count === 1 ? "" : "s"}` : workspace.label;
}

function WorkspacePreview({ workspace }: { workspace: WorkspaceSummary }) {
  const width = window.innerWidth || 1;
  const height = window.innerHeight || 1;
  return (
    <span className={styles.preview} role="tooltip">
      <span className={styles.map} style={{ aspectRatio: `${width} / ${height}` }}>
        {workspace.windows?.map(win => (
          <span key={win.id} style={{
            left: `${100 * (win.x || 0) / width}%`,
            top: `${100 * (win.y || 0) / height}%`,
            width: `${100 * (win.w || 800) / width}%`,
            height: `${100 * (win.h || 600) / height}%`,
            opacity: win.isMinimized ? 0.4 : 1,
            borderColor: win.isFocused ? "#73baff" : "#a0a4b0",
          }}>
            {win.icon && <Image src={win.icon} width={16} height={16} alt="" />}
          </span>
        ))}
      </span>
      {workspaceName(workspace)}
    </span>
  );
}

export default function WorkspaceSwitcher({
  workspaces, activeWorkspace, onSelect, isOpen, onToggle,
}: WorkspaceSwitcherProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  if (!workspaces.length) return null;

  const navigate = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const count = workspaces.length;
    const next = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
    onSelect(workspaces[next].id);
  };

  return (
    <>
      <div className={styles.switcher} role="group" aria-label="Workspace switcher">
        {workspaces.map((workspace, index) => (
          <button key={workspace.id} type="button"
            aria-label={workspaceName(workspace)} aria-pressed={activeWorkspace === workspace.id}
            tabIndex={activeWorkspace === workspace.id ? 0 : -1}
            onClick={() => onSelect(workspace.id)}
            onKeyDown={event => navigate(event, index)}
            onMouseEnter={() => setHovered(workspace.id)} onMouseLeave={() => setHovered(null)}>
            {index + 1}
            {hovered === workspace.id && <WorkspacePreview workspace={workspace} />}
          </button>
        ))}
      </div>
      <PanelPopup className={styles.mobile} label={`Workspace ${activeWorkspace + 1}`}
        title="Switch workspace" icon={activeWorkspace + 1} align="left" isOpen={isOpen} onToggle={onToggle}>
        {workspaces.map(workspace => (
          <button key={workspace.id} type="button" aria-pressed={activeWorkspace === workspace.id}
            onClick={() => onSelect(workspace.id)}>
            {workspaceName(workspace)}{activeWorkspace === workspace.id && " ✓"}
          </button>
        ))}
      </PanelPopup>
    </>
  );
}
