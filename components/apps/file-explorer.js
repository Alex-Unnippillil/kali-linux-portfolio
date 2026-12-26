"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useOPFS from '../../hooks/useOPFS';
import useFileSystemNavigator from '../../hooks/useFileSystemNavigator';
import { fileDraftKey } from '../../services/fileExplorer/recents';
import { ensureHandlePermission } from '../../services/fileExplorer/permissions';
import {
  findNodeByPathIds,
  findNodeByPathNames,
  listDirectory,
  loadFauxFileSystem,
  moveEntry,
  saveFauxFileSystem,
  searchFiles,
  updateFileContent,
} from '../../services/fileExplorer/fauxFileSystem';
import Breadcrumbs from '../ui/Breadcrumbs';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

export async function openFileDialog(options = {}) {
  if (typeof window !== 'undefined' && window.showOpenFilePicker) {
    const [handle] = await window.showOpenFilePicker(options);
    return handle;
  }

  return await new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.oncancel = () => resolve(null);
    if (options?.multiple) input.multiple = true;
    if (options?.types) {
      const accept = options.types
        .map((t) => t.accept && Object.values(t.accept).flat())
        .flat()
        .join(',');
      if (accept) input.accept = accept;
    }
    input.onchange = () => {
      const file = input.files[0];
      resolve(
        file && {
          name: file.name,
          getFile: async () => file,
        }
      );
    };
    input.click();
  });
}

export async function saveFileDialog(options = {}) {
  if (typeof window !== 'undefined' && window.showSaveFilePicker) {
    return await window.showSaveFilePicker(options);
  }

  return {
    name: options?.suggestedName || 'download',
    async createWritable() {
      return {
        async write(data) {
          const blob = data instanceof Blob ? data : new Blob([data]);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = options?.suggestedName || 'download';
          a.click();
          URL.revokeObjectURL(url);
        },
        async close() {},
      };
    },
  };
}

export default function FileExplorer({ context, initialPath, path: pathProp } = {}) {
  const [currentFile, setCurrentFile] = useState(null);
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [comparison, compare] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const draftWrite = useRef(Promise.resolve());
  const fileRequest = useRef(null);
  const [previewData, setPreviewData] = useState(null);
  const [fauxTree, setFauxTree] = useState(null);
  const [fauxPathIds, setFauxPathIds] = useState(['root']);
  const [fauxDirectories, setFauxDirectories] = useState([]);
  const [fauxFiles, setFauxFiles] = useState([]);
  const [fauxBreadcrumbs, setFauxBreadcrumbs] = useState([]);
  const [dragState, setDragState] = useState(null);
  const [searchStatus, setSearchStatus] = useState('idle');
  const [searchProgress, setSearchProgress] = useState({ scanned: 0, skipped: 0 });
  const workerRef = useRef(null);

  const hasWorker = typeof Worker === 'function';
  const {
    supported: opfsSupported,
    root,
    getDir,
    readFile: opfsRead,
    writeFile: opfsWrite,
    deleteFile: opfsDelete,
  } = useOPFS();

  const canUseDirectoryHandles =
    typeof FileSystemDirectoryHandle !== 'undefined' &&
    (typeof FileSystemDirectoryHandle.prototype.entries === 'function' ||
      typeof FileSystemDirectoryHandle.prototype.values === 'function');
  const canPickExternalFolder =
    typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  const canOpenExternal = canPickExternalFolder && canUseDirectoryHandles;
  const isFauxMode = !opfsSupported && !canOpenExternal;
  const {
    currentDirectory: dirHandle,
    directories: dirs,
    files,
    breadcrumbs: path,
    recent,
    locationError,
    openHandle,
    enterDirectory,
    navigateTo,
    goBack: goBackNav,
    openPath,
    setLocationError,
  } = useFileSystemNavigator();
  const [unsavedDir, setUnsavedDir] = useState(null);

  const hasUnsavedChanges = useMemo(
    () => currentFile && content !== savedContent,
    [content, currentFile, savedContent],
  );

  useEffect(() => {
    if (!opfsSupported || !root) return;
    let active = true;
    (async () => {
      const unsaved = await getDir('unsaved');
      if (active) setUnsavedDir(unsaved);
      if (!active) return;
      await openHandle(root, { setAsRoot: true });
    })();
    return () => {
      active = false;
    };
  }, [opfsSupported, root, getDir, openHandle]);

  useEffect(() => {
    if (!opfsSupported || !root) return;
    const requested =
      (context?.initialPath ?? context?.path ?? initialPath ?? pathProp) || '';
    if (!requested) return;
    openPath(requested);
  }, [context, initialPath, pathProp, opfsSupported, root, openPath]);

  const syncFauxDirectory = useCallback((tree, pathIds = ['root']) => {
    if (!tree) return;
    const nodes = findNodeByPathIds(tree, pathIds);
    const current = nodes[nodes.length - 1];
    if (!current) return;
    const { directories, files: fauxFilesList } = listDirectory(current);
    setFauxDirectories(directories);
    setFauxFiles(fauxFilesList);
    setFauxBreadcrumbs(
      nodes.map((node) => ({ name: node.name, id: node.id })),
    );
  }, []);

  useEffect(() => {
    if (!isFauxMode) return;
    const tree = loadFauxFileSystem();
    const requested =
      (context?.initialPath ?? context?.path ?? initialPath ?? pathProp) || '';
    const pathIds = requested
      ? findNodeByPathNames(tree, requested.split('/'))
      : ['root'];
    setFauxTree(tree);
    setFauxPathIds(pathIds);
    syncFauxDirectory(tree, pathIds);
  }, [isFauxMode, context, initialPath, pathProp, syncFauxDirectory]);

  const saveBuffer = (name, data) => {
    if (!unsavedDir) return;
    // A slow older keystroke must not replace a newer draft or resurrect a saved one.
    draftWrite.current = draftWrite.current.then(async () => {
      if (!await opfsWrite(name, data, unsavedDir)) {
        setLocationError('Draft storage unavailable. Save before closing Files.');
      }
    });
  };

  const loadBuffer = async (name) => {
    if (!unsavedDir) return null;
    await draftWrite.current;
    return await opfsRead(name, unsavedDir);
  };

  const removeBuffer = async (name) => {
    await draftWrite.current;
    if (unsavedDir) await opfsDelete(name, unsavedDir);
  };

  const openFolder = async () => {
    if (!canOpenExternal) {
      setLocationError('This browser cannot open external folders. Use the built-in workspace instead.');
      return;
    }
    const proceed = await ensureSaved();
    if (!proceed) return;
    try {
      const handle = await window.showDirectoryPicker();
      const allowed = await ensureHandlePermission(handle);
      if (!allowed) {
        setLocationError('Permission denied while opening folder. Please allow access in the browser prompt.');
        return;
      }
      await openHandle(handle, { recordRecent: true, setAsRoot: true });
    } catch (error) {
      if (error?.name === 'AbortError') return;
      const message =
        error?.name === 'NotAllowedError'
          ? 'Folder access was blocked. Re-run and grant permission to continue.'
          : 'Unable to open folder. Please check your browser permissions.';
      setLocationError(message);
    }
  };

  const openRecent = async (entry) => {
    const proceed = await ensureSaved();
    if (!proceed) return;
    try {
      const allowed = await ensureHandlePermission(entry.handle);
      if (!allowed) {
        setLocationError('Permission denied for this recent location. Please re-authorize access.');
        return;
      }
      await openHandle(entry.handle, { breadcrumbName: entry.name, setAsRoot: true });
    } catch (error) {
      setLocationError(
        error?.name === 'NotAllowedError'
          ? 'Access to this location was blocked. Try reopening and granting permission.'
          : 'Unable to reopen recent location.',
      );
    }
  };

  const readFileContent = async (fileHandle) => {
    const file = await fileHandle.getFile();
    // Never round-trip binary data through an editable UTF-8 string.
    if (/^(image|video|audio)\//i.test(file.type) || file.type === 'application/pdf' ||
        /\.(pdf|webm|mp4|png|gif|jpe?g|webp|zip|wasm)$/i.test(file.name) ||
        new Uint8Array(await file.slice(0, 4096).arrayBuffer()).includes(0)) {
      return { file, binary: true, text: '' };
    }
    if (!file.stream) {
      return { text: await file.text(), file };
    }

    const reader = file.stream().getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { text, file };
  };

  const buildPreview = (fileName, file, text, options = {}) => {
    const lower = fileName.toLowerCase();
    const directUrl = typeof options.url === 'string' ? options.url : null;
    if (lower.match(/\.(png|jpg|jpeg|gif|webp|svg)$/)) {
      if (directUrl) {
        return { type: 'image', url: directUrl };
      }
      return { type: 'image', url: URL.createObjectURL(file) };
    }
    if (lower.endsWith('.pdf')) {
      if (directUrl) {
        return { type: 'pdf', url: directUrl };
      }
      return { type: 'pdf', url: URL.createObjectURL(file) };
    }
    if (file && /\.(webm|mp4)$/i.test(lower)) {
      return { type: 'video', url: URL.createObjectURL(file) };
    }
    if (lower.endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        return { type: 'json', text: JSON.stringify(parsed, null, 2) };
      } catch {
        return { type: 'text', text };
      }
    }
    if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
      const html = DOMPurify.sanitize(marked.parse(text));
      return { type: 'markdown', html };
    }
    if (directUrl) {
      return { type: 'link', url: directUrl };
    }
    return { type: 'text', text };
  };

  const ensureSaved = async () => {
    if (saving) return false;
    if (!hasUnsavedChanges) return true;
    const shouldSave = window.confirm(
      'You have unsaved changes. Click OK to save before continuing, or Cancel to stay on this file.',
    );
    if (!shouldSave) return false;
    return saveFile(true);
  };

  const openFile = async (file) => {
    const proceed = await ensureSaved();
    if (!proceed) return;
    const request = {};
    fileRequest.current = request;
    setLocationError(null);
    try {
      setLoading(true);
      const { text: streamed, file: fetched, binary } = await readFileContent(file.handle);
      const draftKey = !binary && opfsSupported ? await fileDraftKey(path, file.name, root) : null;
      const unsaved = !binary && opfsSupported ? await loadBuffer(draftKey) : null;
      if (fileRequest.current !== request) return;
      const text = unsaved ?? streamed;
      setPreviewData(buildPreview(file.name, fetched, text));
      setCurrentFile({ ...file, binary, draftKey });
      compare(unsaved!=null && unsaved!==streamed ? {text:streamed, changed:false} : null);
      setContent(text);
      setSavedContent(streamed);
    } catch (error) {
      if (fileRequest.current !== request) return;
      const message =
        error?.name === 'NotAllowedError'
          ? 'Permission denied while opening file. Please allow access and retry.'
          : 'Unable to open file. The handle may no longer be available.';
      setLocationError(message);
    } finally {
      if (fileRequest.current === request) setLoading(false);
    }
  };

  const openFauxFile = async (file) => {
    const proceed = await ensureSaved();
    if (!proceed) return;
    compare(null);
    setCurrentFile({ ...file, virtual: true, directory: fauxPathIds });
    setPreviewData(null);
    setContent('');
    setSavedContent('');
    const text = file?.content ?? '';
    setContent(text);
    setSavedContent(text);
    setPreviewData(buildPreview(file.name, null, text, { url: file.url }));
  };

  const openFauxDir = (dir) => {
    void (async () => {
      const proceed = await ensureSaved();
      if (!proceed || !fauxTree) return;
      const nextPath = [...fauxPathIds, dir.id];
      setFauxPathIds(nextPath);
      syncFauxDirectory(fauxTree, nextPath);
    })();
  };

  const openDir = (dir) => {
    void (async () => {
      const proceed = await ensureSaved();
      if (proceed) enterDirectory(dir);
    })();
  };

  const navigateToBreadcrumb = (index) => {
    void (async () => {
      const proceed = await ensureSaved();
      if (proceed) navigateTo(index);
    })();
  };

  const goBack = () => {
    void (async () => {
      const proceed = await ensureSaved();
      if (!proceed) return;
      if (!isFauxMode) {
        goBackNav();
        return;
      }
      if (!fauxTree || fauxPathIds.length <= 1) return;
      const nextPath = fauxPathIds.slice(0, -1);
      setFauxPathIds(nextPath);
      syncFauxDirectory(fauxTree, nextPath);
    })();
  };

  const saveFile = async (confirmed = false) => {
    if (!currentFile || currentFile.binary || currentFile.url || saving || loading) return false;
    setLocationError(null);
    if (currentFile.virtual) {
      const nextTree = updateFileContent(fauxTree, currentFile.directory, currentFile.id, content);
      if (nextTree === fauxTree || !saveFauxFileSystem(nextTree)) {
        setLocationError('Could not save. Keep this file open and check browser storage.');
        return false;
      }
      setFauxTree(nextTree);
      syncFauxDirectory(nextTree, fauxPathIds);
      setSavedContent(content);
      setPreviewData(buildPreview(currentFile.name, null, content));
      return true;
    }
    setSaving(true);
    try {
      const latest = await readFileContent(currentFile.handle);
      if (latest.binary || latest.text !== savedContent) {
        compare({text:latest.binary ? 'Binary content' : latest.text, changed:true});
        setLocationError('The file changed outside this window. The original is unchanged. Save the draft as a separate copy.');
        return false;
      }
      if (comparison && confirmed !== true && !window.confirm('Replace the original file with this recovered draft?')) return false;
      const writable = await currentFile.handle.createWritable();
      await writable.write(content);
      await writable.close();
      compare(null);
      if (opfsSupported) await removeBuffer(currentFile.draftKey);
      setSavedContent(content);
      if (previewData?.type === 'markdown' || previewData?.type === 'json') {
        setPreviewData(buildPreview(currentFile.name, null, content));
      }
      return true;
    } catch (error) {
      setLocationError(
        error?.name === 'NotAllowedError'
          ? 'Save permission denied. Please allow file writes in the browser prompt.'
          : 'Failed to save file.',
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const onChange = (e) => {
    const text = e.target.value;
    setContent(text);
    if (opfsSupported && currentFile && !currentFile.virtual) saveBuffer(currentFile.draftKey, text);
  };

  const resetSearch = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setResults([]);
    setSearchStatus('idle');
  };

  const runSearch = () => {
    if (isFauxMode) {
      if (!fauxTree) return;
      setSearchStatus('done');
      setSearchProgress({ scanned: 0, skipped: 0 });
      const matches = searchFiles(fauxTree, query);
      setResults(
        matches.map((match) => ({
          kind: 'faux',
          path: match.path,
          name: match.file.name,
          id: match.file.id,
        })),
      );
      return;
    }
    if (!dirHandle || !hasWorker) {
      setLocationError('Search requires an open folder and browser worker support.');
      return;
    }
    setLocationError(null);
    setSearchStatus('searching');
    setSearchProgress({ scanned: 0, skipped: 0 });
    setResults([]);
    if (workerRef.current) workerRef.current.terminate();
    const fail = () => {
      resetSearch();
      setLocationError('Search failed. Reopen the folder and try again.');
    };
    try {
      const worker = new Worker(new URL('./find.worker.js', import.meta.url));
      workerRef.current = worker;
      worker.onerror = () => { if (workerRef.current === worker) fail(); };
      worker.onmessage = (e) => {
        if (workerRef.current !== worker) return;
        const payload = e.data;
        if (!payload) return;
        if (payload.type === 'result') {
          setResults((r) => [...r, { file: payload.file, line: payload.line, text: payload.text }]);
        }
        if (payload.type === 'progress') {
          setSearchProgress({ scanned: payload.scanned ?? 0, skipped: payload.skipped ?? 0 });
        }
        if (payload.type === 'done') {
          setSearchProgress({ scanned: payload.scanned ?? 0, skipped: payload.skipped ?? 0 });
          setSearchStatus(payload.cancelled ? 'idle' : 'done');
          workerRef.current?.terminate();
          workerRef.current = null;
        }
      };
      worker.postMessage({
        directoryHandle: dirHandle,
        query,
        options: {
          caseSensitive: false,
          allowLargeFiles: false,
          maxFileSizeBytes: 1024 * 1024,
          skipBinary: true,
        },
      });
    } catch {
      fail();
    }
  };

  const stopSearch = () => {
    if (!workerRef.current) return;
    resetSearch();
  };

  useEffect(() => {
    setLoading(false);
    resetSearch();
    return () => {
      fileRequest.current = null;
      workerRef.current?.terminate();
    };
  }, [dirHandle]);

  useEffect(() => () => {
    if (previewData?.url) {
      if (previewData.url.startsWith('blob:')) {
        URL.revokeObjectURL(previewData.url);
      }
    }
  }, [previewData]);

  const activeDirs = isFauxMode ? fauxDirectories : dirs;
  const activeFiles = isFauxMode ? fauxFiles : files;
  const activeBreadcrumbs = isFauxMode ? fauxBreadcrumbs : path;

  const handleFauxDrop = (targetDirId) => {
    if (!fauxTree || !dragState) return;
    if (!targetDirId || targetDirId === dragState.id) return;
    const targetPath = [...fauxPathIds, targetDirId];
    const nextTree = moveEntry(fauxTree, dragState.sourcePath, dragState.id, targetPath);
    if (!saveFauxFileSystem(nextTree)) {
      setLocationError('Could not move this item. Check browser storage.');
      return;
    }
    if (currentFile?.id === dragState.id) setCurrentFile({ ...currentFile, directory: targetPath });
    setFauxTree(nextTree);
    syncFauxDirectory(nextTree, fauxPathIds);
    setDragState(null);
  };

  const readOnly = currentFile?.binary || Boolean(currentFile?.url);
  const openExternal = (url) => {
    if (typeof window === 'undefined') return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 text-white text-sm overflow-auto">
      <div className="flex flex-wrap items-center gap-2 p-2 bg-slate-800 border-b border-white/10">
        <button
          onClick={isFauxMode
            ? () => {
                if (!fauxTree) return;
                setFauxPathIds(['root']);
                syncFauxDirectory(fauxTree, ['root']);
              }
            : openFolder}
          className={`px-2 py-1 rounded ${
            isFauxMode || canOpenExternal
              ? 'bg-black bg-opacity-50'
              : 'bg-black bg-opacity-30 cursor-not-allowed'
          }`}
          disabled={!isFauxMode && !canOpenExternal}
        >
          {isFauxMode ? 'Go Home' : 'Open Folder'}
        </button>
        {activeBreadcrumbs.length > 1 && (
          <button onClick={goBack} className="px-2 py-1 bg-black bg-opacity-50 rounded">
            Back
          </button>
        )}
        <div className="min-w-0 overflow-auto"><Breadcrumbs
          path={activeBreadcrumbs}
          onNavigate={(index) => {
            if (isFauxMode) {
              if (!fauxTree) return;
              const nextPath = fauxPathIds.slice(0, index + 1);
              setFauxPathIds(nextPath);
              syncFauxDirectory(fauxTree, nextPath);
            } else {
              navigateToBreadcrumb(index);
            }
          }}
        /></div>
        {loading && <span role="status">Opening file…</span>}
        {locationError && (
          <div className="text-xs text-red-300" role="status">
            {locationError}
          </div>
        )}
        {isFauxMode && (
          <div className="text-xs text-sky-200">Demo file system</div>
        )}
        {!isFauxMode && opfsSupported && (
          <div className="text-xs text-sky-200">Workspace mode</div>
        )}
        {currentFile && (
          <div className="flex items-center space-x-2 ml-auto">
            {hasUnsavedChanges && (
              <span className="text-xs text-yellow-200" aria-live="polite">
                Unsaved changes
              </span>
            )}
            <button
              onClick={saveFile}
              disabled={!hasUnsavedChanges || readOnly || saving || loading}
              className={`px-2 py-1 rounded ${
                hasUnsavedChanges && !(currentFile.virtual && currentFile.url)
                  ? 'bg-green-700 hover:bg-green-600'
                  : 'bg-black bg-opacity-40 cursor-not-allowed'
              }`}
            >
              {saving ? 'Saving…' : readOnly
                ? 'Read-only'
                : hasUnsavedChanges
                  ? 'Save changes'
                  : 'Saved'}
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-1 min-h-48 overflow-hidden">
        <div className="w-[35%] max-w-52 shrink-0 overflow-auto border-r border-slate-700 bg-slate-900">
          <div className="p-2 font-bold">Recent</div>
          {isFauxMode
            ? (
              <div className="px-2 text-xs text-slate-300">
                Recents are available in real file mode.
              </div>
            )
            : recent.map((r) => (
                <button type="button"
                  key={r.id}
                  className="block w-full break-words text-left px-2 py-1 hover:bg-sky-900"
                  onClick={() => openRecent(r)}
                >
                  {r.name}
                </button>
              ))}
          <div className="p-2 font-bold">Directories</div>
          {activeDirs.map((d, i) => (
            <button type="button"
              key={i}
              className="block w-full break-words px-2 py-1 text-left focus-visible:ring-2 cursor-pointer hover:bg-black hover:bg-opacity-30"
              onClick={() => (isFauxMode ? openFauxDir(d) : openDir(d))}
              onDragOver={(event) => {
                if (!isFauxMode) return;
                event.preventDefault();
              }}
              onDrop={() => handleFauxDrop(d.id)}
            >
              {d.name}
            </button>
          ))}
          <div className="p-2 font-bold">Files</div>
          {activeFiles.map((f, i) => (
            <button type="button"
              key={i}
              className="block w-full break-words px-2 py-1 text-left focus-visible:ring-2 cursor-pointer hover:bg-black hover:bg-opacity-30"
              onClick={() => (isFauxMode ? openFauxFile(f) : openFile(f))}
              draggable={isFauxMode}
              onDragStart={() => {
                if (!isFauxMode) return;
                setDragState({ id: f.id, sourcePath: fauxPathIds });
              }}
              onDragEnd={() => {
                if (isFauxMode) setDragState(null);
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
        <div className="min-w-0 flex-1 flex flex-col">
          {!currentFile && (
            <div className="flex-1 grid place-content-center gap-2 overflow-auto p-3 text-center">
              <strong className="text-sky-200">Select a file</strong>
              <p className="max-w-xs text-sm text-slate-300">Choose a folder to browse its files or search below.</p>
            </div>
          )}
          {currentFile && (
            <div className="flex flex-col flex-1 overflow-auto">
              <div className="flex items-center justify-between px-2 py-1 border-b border-gray-600 bg-black bg-opacity-20">
                <div className="font-semibold break-all">{currentFile.name}</div>
                {loading && <div className="text-xs text-gray-300">Loading...</div>}
              </div>
              {previewData && previewData.type !== 'text' && (
                <div className="p-2 border-b border-gray-700 overflow-auto max-h-64 bg-black bg-opacity-20">
                  {previewData.type === 'image' && (
                    <img src={previewData.url} alt={`${currentFile.name} preview`} className="max-h-60 mx-auto" />
                  )}
                  {previewData.type === 'video' && <video className="mx-auto max-h-60 max-w-full" src={previewData.url} aria-label="Video preview" controls playsInline />}
                  {previewData.type === 'pdf' && (
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span>PDF preview available</span>
                      <button
                        onClick={() => openExternal(previewData.url)}
                        className="px-2 py-1 bg-black bg-opacity-50 rounded"
                      >
                        Open PDF
                      </button>
                    </div>
                  )}
                  {previewData.type === 'json' && (
                    <pre className="whitespace-pre-wrap text-xs bg-black bg-opacity-30 p-2 rounded">{previewData.text}</pre>
                  )}
                  {previewData.type === 'markdown' && (
                    <div
                      className="prose prose-invert max-w-none"
                      dangerouslySetInnerHTML={{ __html: previewData.html }}
                    />
                  )}
                  {previewData.type === 'link' && (
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span>Open this file in a new tab.</span>
                      <button
                        onClick={() => openExternal(previewData.url)}
                        className="px-2 py-1 bg-black bg-opacity-50 rounded"
                      >
                        Open
                      </button>
                    </div>
                  )}
                </div>
              )}
              {comparison && !readOnly && <section aria-label="Compare draft" className="p-3 bg-slate-800 text-white space-y-2 max-h-52 overflow-auto shrink-0">
                <strong>{comparison.changed ? 'File changed on disk' : 'Recovered draft'}</strong>
                <div className="grid gap-2 grid-cols-2">
                  <label>Original on disk<textarea aria-label="Original on disk" readOnly value={comparison.text} className="w-full bg-slate-950 p-2 font-mono text-xs" /></label>
                  <label>Your draft<textarea aria-label="Draft comparison" readOnly value={content} className="w-full bg-slate-950 p-2 font-mono text-xs" /></label>
                </div>
                <button className="rounded bg-sky-200 px-3 py-1 text-slate-950" onClick={()=>{
                  const a=document.createElement('a');
                  a.download=currentFile.name+'.draft.txt';
                  a.href=URL.createObjectURL(new Blob([content],{type:'text/plain'}));
                  a.click();
                  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
                }}>Download draft copy</button>
                <button className="px-3 py-1" onClick={async()=>{
                  if (!window.confirm('Discard this draft and reopen the file from disk?')) return;
                  setLoading(true);
                  try {
                    const latest=await readFileContent(currentFile.handle);
                    if (latest.binary) throw new Error();
                    if (opfsSupported) await removeBuffer(currentFile.draftKey);
                    setContent(latest.text);
                    setSavedContent(latest.text);
                    setPreviewData(buildPreview(currentFile.name,latest.file,latest.text));
                    setLocationError(null);
                    compare(null);
                  } catch {
                    setLocationError('Could not reload the text file. Your draft is still here.');
                  } finally {setLoading(false)}
                }}>Reload from disk</button>
              </section>}
              {readOnly ? <p className="p-3 text-slate-300">Read-only file</p> : <textarea
                className="min-h-24 flex-1 p-3 font-mono bg-slate-950 focus-visible:outline-sky-400"
                value={content}
                onChange={onChange}
                aria-label="File content"
                readOnly={loading || saving}
              />}
            </div>
          )}
          <div className="p-2 border-t border-gray-600 overflow-auto">
            <div className="flex flex-wrap gap-2"><input
              value={query}
              onChange={(e) => { resetSearch(); setQuery(e.target.value); }}
              onKeyDown={e => { if (e.key === 'Enter' && query.trim()) runSearch(); }}
              placeholder={isFauxMode ? 'Find by name' : 'Find in files'}
              className="min-w-0 flex-1 rounded-md bg-slate-800 border border-slate-600 p-2"
              aria-label="Find in files"
            />
            <button disabled={!query.trim()} onClick={runSearch} className="px-3 py-2 bg-sky-300 text-slate-950 font-medium disabled:opacity-50 rounded-md">
              Search
            </button>
            {searchStatus === 'searching' && (
              <button
                onClick={stopSearch}
                className="ml-2 px-2 py-1 bg-black bg-opacity-50 rounded"
              >
                Stop
              </button>
            )}
            </div>
            {searchStatus === 'done' && <p className="pt-2 text-xs text-sky-200" role="status">{results.length ? `${results.length} matches` : 'No matches'}</p>}
            {!isFauxMode && searchStatus !== 'idle' && (
              <span className="ml-3 text-xs text-slate-300">
                Scanned {searchProgress.scanned}{' '}
                files{searchProgress.skipped ? `, skipped ${searchProgress.skipped}` : ''}
              </span>
            )}
            <div className="max-h-40 overflow-auto mt-2">
              {results.map((r, i) => (
                <div key={i} className="break-all">
                  {r.kind === 'faux' ? (
                    <>
                      <span className="font-bold">{r.path}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-bold">{r.file}:{r.line}</span> {r.text}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
