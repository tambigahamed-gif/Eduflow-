import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteOfflinePdf, offlinePdfKey, saveOfflinePdf } from './offlinePdfStore';

afterEach(() => vi.unstubAllGlobals());

describe('cache PDF hors ligne', () => {
  it('partitionne les clés par compte', () => {
    expect(offlinePdfKey('user-a', 'resource-1')).toBe('user-a:resource-1');
    expect(offlinePdfKey('user-b', 'resource-1')).not.toBe(offlinePdfKey('user-a', 'resource-1'));
  });

  it('refuse un enregistrement non-PDF avant tout accès au stockage', async () => {
    const entry = { id: 'user-a:resource-1', resourceId: 'resource-1', ownerId: 'user-a', title: 'Document', fileName: 'doc.pdf', mimeType: 'application/pdf' as const, size: 1, savedAt: new Date().toISOString(), blob: new Blob(['x'], { type: 'text/plain' }) };
    await expect(saveOfflinePdf(entry)).rejects.toThrow('Seuls les PDF');
  });

  it('signale quand IndexedDB est indisponible', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(deleteOfflinePdf('user-a', 'resource-1')).rejects.toThrow('pas disponible');
  });
});
