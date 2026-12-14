export type OfflinePdf = {
  id: string;
  resourceId: string;
  ownerId: string;
  title: string;
  fileName: string;
  mimeType: 'application/pdf';
  size: number;
  savedAt: string;
  blob: Blob;
};

const DB_NAME = 'eduschole-offline-pdfs';
const STORE = 'downloads';
const DB_VERSION = 1;

export function offlinePdfKey(ownerId: string, resourceId: string): string {
  return `${ownerId}:${resourceId}`;
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Le stockage hors ligne n’est pas disponible dans ce navigateur.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Impossible d’ouvrir la bibliothèque hors ligne.'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore, resolve: (value: T) => void, reject: (error: Error) => void) => void): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    operation(tx.objectStore(STORE), resolve, reject);
    tx.oncomplete = () => db.close();
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error('Échec de la bibliothèque hors ligne.')); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Opération hors ligne annulée.')); };
  });
}

export function saveOfflinePdf(entry: OfflinePdf): Promise<void> {
  if (!entry.ownerId || !entry.resourceId || entry.id !== offlinePdfKey(entry.ownerId, entry.resourceId) || entry.mimeType !== 'application/pdf' || entry.blob.type !== 'application/pdf') return Promise.reject(new Error('Seuls les PDF autorisés peuvent être enregistrés hors ligne.'));
  return transaction<void>('readwrite', (store, resolve, reject) => {
    const request = store.put(entry);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Impossible d’enregistrer le PDF.'));
  });
}

export function listOfflinePdfs(ownerId: string): Promise<OfflinePdf[]> {
  if (!ownerId) return Promise.resolve([]);
  return transaction<OfflinePdf[]>('readonly', (store, resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve((request.result as OfflinePdf[]).filter((entry) => entry.ownerId === ownerId).sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
    request.onerror = () => reject(request.error ?? new Error('Impossible de lire les PDF enregistrés.'));
  });
}

export function deleteOfflinePdf(ownerId: string, resourceId: string): Promise<void> {
  return transaction<void>('readwrite', (store, resolve, reject) => {
    const request = store.get(offlinePdfKey(ownerId, resourceId));
    request.onsuccess = () => {
      const entry = request.result as OfflinePdf | undefined;
      if (!entry || entry.ownerId !== ownerId) { resolve(); return; }
      const deletion = store.delete(entry.id);
      deletion.onsuccess = () => resolve();
      deletion.onerror = () => reject(deletion.error ?? new Error('Impossible de supprimer le PDF.'));
    };
    request.onerror = () => reject(request.error ?? new Error('Impossible de vérifier le PDF.'));
  });
}

export function clearOfflinePdfs(ownerId: string): Promise<void> {
  if (!ownerId) return Promise.resolve();
  return transaction<void>('readwrite', (store, resolve, reject) => {
    const request = store.getAllKeys();
    request.onsuccess = () => {
      const keys = request.result;
      let remaining = keys.length;
      if (!remaining) { resolve(); return; }
      for (const key of keys) {
        const get = store.get(key);
        get.onsuccess = () => {
          if ((get.result as OfflinePdf | undefined)?.ownerId !== ownerId) { if (--remaining === 0) resolve(); return; }
          const del = store.delete(key);
          del.onsuccess = () => { if (--remaining === 0) resolve(); };
          del.onerror = () => reject(del.error ?? new Error('Impossible de vider les téléchargements du compte.'));
        };
        get.onerror = () => reject(get.error ?? new Error('Impossible de vérifier la bibliothèque hors ligne.'));
      }
    };
    request.onerror = () => reject(request.error ?? new Error('Impossible de vider la bibliothèque hors ligne.'));
  });
}
