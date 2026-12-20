// The WAV of a sound of one's own. The profile only remembers the hash and the name
// (lib/user-sounds.js). The bytes stay on this device, like progress photos.

const DB = 'opengym-sounds'
const STORE = 'wav'

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const soundStore = {
  async put(hash, blob) {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite')
      t.objectStore(STORE).put(blob, hash)
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
    })
  },
  async get(hash) {
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(hash)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
  },
  async del(hash) {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite')
      t.objectStore(STORE).delete(hash)
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
    })
  },
}
