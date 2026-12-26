"use client";

import React, { useMemo } from 'react';
import ArcadeShelf from './arcade/ArcadeShelf';

const sortByTitle = (items = []) => {
  return items.slice().sort((a, b) => {
    const titleA = (a?.title || a?.id || '').toLowerCase();
    const titleB = (b?.title || b?.id || '').toLowerCase();
    if (titleA < titleB) return -1;
    if (titleA > titleB) return 1;
    return 0;
  });
};

const DesktopFolder = ({ context = {}, openApp }) => {
  const sortedItems = useMemo(
    () => sortByTitle(Array.isArray(context.folderItems) ? context.folderItems : []),
    [context.folderItems],
  );
  const handleOpen = (id) => {
    if (typeof openApp === 'function' && id) {
      openApp(id);
    }
  };

  if (!sortedItems.length) {
    return (
      <div className="grid h-full place-content-center gap-2 p-6 text-center text-slate-200">
        <h2 className="text-lg font-semibold">{context.folderTitle || 'Folder'}</h2>
        <p>No shortcuts in this folder yet.</p>
        <p className="text-sm">Drag apps from the desktop or use the context menu to add them here.</p>
      </div>
    );
  }

  return (
    <ArcadeShelf
      key={context.folderId}
      games={sortedItems}
      title={context.folderTitle || 'Folder'}
      folderId={context.folderId}
      open={handleOpen}
    />
  );
};

export const displayDesktopFolder = (addFolder, openApp, context) => (
  <DesktopFolder openApp={openApp} context={context} />
);

export default DesktopFolder;
