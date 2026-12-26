import {
  fetchRecentDirectories,
  fileDraftKey,
  persistRecentDirectory,
  resetRecentsDbForTests,
} from '../../../services/fileExplorer/recents';

const DB_NAME = 'file-explorer';

function deleteDatabase(name: string) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

describe('recents store', () => {
  beforeEach(async () => {
    await resetRecentsDbForTests();
    await deleteDatabase(DB_NAME);
  });

  it('dedupes recent entries using the fallback metadata comparison', async () => {
    const handle = { name: 'Docs' } as FileSystemDirectoryHandle;
    const duplicate = { name: 'Docs' } as FileSystemDirectoryHandle;

    await persistRecentDirectory(handle, 'Docs');
    await persistRecentDirectory(duplicate, 'Docs');

    const entries = await fetchRecentDirectories();
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('Docs');
  });

  it('separates unrelated same-name folders, resuming only a verified handle', async () => {
    const folder = (token: number, denied = false) => {
      // Like a browser handle, the identity API is not an enumerable property.
      const handle = { name: 'Docs', token };
      Object.defineProperty(handle, 'isSameEntry', {
        value: async (other: typeof handle) => {
          if (denied) throw new Error('No permission');
          return token === other.token;
        },
      });
      return handle as unknown as FileSystemDirectoryHandle;
    };
    const key = (handle: FileSystemDirectoryHandle) =>
      fileDraftKey([{ handle, name: 'Docs' }], 'plan.txt', null);
    const first = folder(1);
    const second = folder(2);
    await persistRecentDirectory(first);
    const original = await key(first);
    await persistRecentDirectory(second);
    expect(await key(second)).not.toBe(original);
    const reopened = folder(1);
    await persistRecentDirectory(reopened);
    expect(await key(reopened)).toBe(original);
    const entries = await fetchRecentDirectories();
    expect(entries).toHaveLength(2);
    expect(await Promise.all(entries.map(entry => key(entry.handle))))
      .toEqual(expect.arrayContaining([original, await key(second)]));
    expect(await key(folder(1, true))).not.toBe(original);
  });

  it('keeps workspace recovery names and isolates unverified external folders', async () => {
    const workspace = { name: '' } as FileSystemDirectoryHandle;
    const root = [{ name: '', handle: workspace }];
    const docs = { name: 'Docs' } as FileSystemDirectoryHandle;
    const path = [...root, { name: docs.name, handle: docs }];
    expect(await fileDraftKey(root, 'draft.txt', workspace)).toBe('draft.txt');
    expect(await fileDraftKey(path, 'draft.txt', workspace)).toBe(
      encodeURIComponent(JSON.stringify(['Docs', 'draft.txt'])),
    );
    const external = (handle: FileSystemDirectoryHandle) =>
      fileDraftKey([{ name: handle.name, handle }], 'draft.txt', workspace);
    const draft = await external(docs);
    expect(await external(docs)).toBe(draft);
    expect(await external({ name: 'Docs' } as FileSystemDirectoryHandle)).not.toBe(draft);
    expect(draft).not.toBe(await fileDraftKey(path, 'draft.txt', workspace));
  });

  it('trims the recents list to the maximum limit', async () => {
    const handles = Array.from({ length: 12 }, (_, index) => ({
      name: `Folder ${index + 1}`,
    })) as FileSystemDirectoryHandle[];

    for (const handle of handles) {
      await persistRecentDirectory(handle, handle.name);
    }

    const entries = await fetchRecentDirectories();
    expect(entries).toHaveLength(10);
  });
});
