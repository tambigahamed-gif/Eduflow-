type UploadStart = { sessionId: string; partSize: number };
type UploadedFile = { uploaded: true; fileId: string; objectKey: string; fileName: string; mimeType: string; fileSize: number };
type PartReceipt = { PartNumber: number; ETag: string };
const API = '/api/learning-media';

async function api<T>(token: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(API, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload), signal,
  });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || `Erreur du service vidéo (${response.status}).`);
  return result;
}

function putPart(url: string, blob: Blob, signal: AbortSignal, onProgress: (loaded: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const cleanup = () => signal.removeEventListener('abort', abort);
    const finish = (action: () => void) => { if (settled) return; settled = true; cleanup(); action(); };
    const abort = () => { xhr.abort(); finish(() => reject(new DOMException('Upload annulé.', 'AbortError'))); };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    xhr.open('PUT', url);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onerror = () => finish(() => reject(new Error('Erreur réseau pendant le téléversement direct vers R2.')));
    xhr.onabort = () => finish(() => reject(new DOMException('Upload annulé.', 'AbortError')));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return finish(() => reject(new Error(`R2 a refusé une partie de la vidéo (HTTP ${xhr.status}).`)));
      const etag = xhr.getResponseHeader('ETag')?.replaceAll('"', '');
      if (!etag) return finish(() => reject(new Error('R2 n’a pas exposé l’ETag de la partie; vérifiez la règle CORS du bucket.')));
      finish(() => resolve(etag));
    };
    xhr.send(blob);
  });
}

/** Upload direct browser-to-R2; the application backend signs each part and never proxies file bytes. */
export async function uploadR2Video(
  file: File,
  submissionId: string,
  token: string,
  signal: AbortSignal,
  onProgress: (loadedBytes: number, totalBytes: number) => void,
): Promise<UploadedFile> {
  const start = await api<UploadStart>(token, { action: 'begin', submissionId, fileName: file.name, mimeType: file.type, fileSize: file.size }, signal);
  const count = Math.ceil(file.size / start.partSize);
  const receipts: PartReceipt[] = [];
  const loadedByPart = new Map<number, number>();
  const report = () => onProgress([...loadedByPart.values()].reduce((sum, value) => sum + value, 0), file.size);
  try {
    for (let first = 1; first <= count; first += 3) {
      const batch = Array.from({ length: Math.min(3, count - first + 1) }, (_, offset) => first + offset);
      const results = await Promise.all(batch.map(async (partNumber) => {
        const startByte = (partNumber - 1) * start.partSize;
        const blob = file.slice(startByte, Math.min(file.size, startByte + start.partSize));
        let lastError: unknown;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const signed = await api<{ url: string }>(token, { action: 'signPart', sessionId: start.sessionId, partNumber, fileSize: file.size }, signal);
            const etag = await putPart(signed.url, blob, signal, (loaded) => { loadedByPart.set(partNumber, loaded); report(); });
            loadedByPart.set(partNumber, blob.size); report();
            return { PartNumber: partNumber, ETag: etag };
          } catch (error) {
            lastError = error;
            if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
            loadedByPart.set(partNumber, 0); report();
            if (attempt === 2) throw error;
          }
        }
        throw lastError;
      }));
      receipts.push(...results);
    }
    return await api<UploadedFile>(token, { action: 'complete', sessionId: start.sessionId, parts: receipts }, signal);
  } catch (error) {
    try { await api(token, { action: 'abort', sessionId: start.sessionId }); } catch { /* Preserve the original upload error; the R2 lifecycle rule cleans abandoned multipart data. */ }
    throw error;
  }
}
