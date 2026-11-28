import type { ClaimRecord } from "./types";

const DATABASE = "listing-tool-shipments-v1";
const STORE = "shipments";
const readError = "Could not read the older shipments in this browser.";

export function readLegacyShipments(): Promise<ClaimRecord[]> {
  if (!window.indexedDB) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onerror = () => missing ? resolve([]) : reject(new Error(readError));
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.close();
        resolve([]);
        return;
      }
      const transaction = db.transaction(STORE, "readonly");
      const data = transaction.objectStore(STORE).getAll();
      transaction.oncomplete = () => { db.close(); resolve(data.result); };
      transaction.onabort = () => { db.close(); reject(new Error(readError)); };
    };
  });
}
