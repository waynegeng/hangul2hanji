"use strict";

const ParagraphCache = (() => {
  const limit = 400;
  let database;

  function open() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open("hangul2hanji-paragraphs", 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore("paragraphs", { keyPath: "key" });
          store.createIndex("savedAt", "savedAt");
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => {
        database = undefined;
        throw error;
      });
    }
    return database;
  }

  async function read(key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("paragraphs", "readonly");
      const request = transaction.objectStore("paragraphs").get(key);
      request.onsuccess = () => resolve(request.result?.edits);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async function write(key, edits) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("paragraphs", "readwrite");
      const store = transaction.objectStore("paragraphs");
      store.put({ key, edits, savedAt: Date.now() });
      const count = store.count();
      count.onsuccess = () => {
        let excess = count.result - limit;
        if (excess <= 0) return;
        const oldest = store.index("savedAt").openCursor();
        oldest.onsuccess = () => {
          const cursor = oldest.result;
          if (!cursor) return;
          cursor.delete();
          if (--excess > 0) cursor.continue();
        };
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  }

  return { read, write };
})();
