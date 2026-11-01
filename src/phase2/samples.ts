export const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;
export const MAX_SAMPLE_SECONDS = 30;
// Stable legacy storage identifier: retain existing saved layouts, profiles and audio after the SYNQit rename.
const DATABASE = 'midid.samples.v1';
const STORE = 'samples';

export type SampleAsset = { id: string; name: string; blob: Blob; duration: number; type: string };
export const BUILTIN_SAMPLES = [
  { id: 'builtin:kick', name: 'Kick', url: '/samples/phase0-kick.wav' },
  { id: 'builtin:snare', name: 'Snare', url: '/samples/phase2-snare.wav' },
  { id: 'builtin:hat', name: 'Hi-Hat', url: '/samples/phase2-hat.wav' },
] as const;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 操作失敗'));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('無法開啟 Sample 資料庫'));
    request.onblocked = () => reject(new Error('Sample 資料庫正在其他分頁使用；請關閉其他分頁後重試'));
  });
}

async function operate<T>(mode: IDBTransactionMode, create: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, mode);
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('Sample 儲存失敗'));
      transaction.onerror = () => reject(transaction.error ?? new Error('Sample 儲存失敗'));
    });
    const [result] = await Promise.all([requestResult(create(transaction.objectStore(STORE))), completed]);
    return result;
  } finally { db.close(); }
}

export async function listSamples(): Promise<SampleAsset[]> {
  return operate('readonly', (store) => store.getAll());
}

export async function getSample(id: string): Promise<SampleAsset | undefined> {
  return operate('readonly', (store) => store.get(id));
}

export async function putSample(asset: SampleAsset): Promise<void> {
  await operate('readwrite', (store) => store.put(asset));
}

export async function removeSample(id: string): Promise<void> {
  await operate('readwrite', (store) => store.delete(id));
}

export async function decodeSample(blob: Blob): Promise<AudioBuffer> {
  if (blob.size === 0 || blob.size > MAX_SAMPLE_BYTES) throw new Error('音檔需介於 1 Byte 與 10 MB 之間');
  const decoder = new OfflineAudioContext(1, 1, 44100);
  let buffer: AudioBuffer;
  try { buffer = await decoder.decodeAudioData(await blob.arrayBuffer()); }
  catch { throw new Error('此瀏覽器無法解碼這個音檔'); }
  if (buffer.duration > MAX_SAMPLE_SECONDS) throw new Error('音檔最長 30 秒');
  return buffer;
}
