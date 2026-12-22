// Opens the encrypted protocol pages (built by ../build-docs.mjs). The password is typed once per phone:
// the derived key is kept in IndexedDB as non-extractable, the password itself is never stored.
const bytes = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
const open = (key, data) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));

export const loadIndex = () => fetch('docs/index.json').then((r) => r.json()).catch(() => null);

function store(mode, run) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('cicu', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const action = run(req.result.transaction('keys', mode).objectStore('keys'));
      action.onsuccess = () => resolve(action.result);
      action.onerror = () => reject(action.error);
    };
  });
}

const fits = (index, key) => open(key, bytes(index.check)).then(() => true, () => false);

export async function savedKey(index) {
  const key = await store('readonly', (s) => s.get('docs')).catch(() => null);
  return key && (await fits(index, key)) ? key : null;
}

export async function unlock(index, password) {
  const clean = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(index.salt), iterations: index.iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  if (!(await fits(index, key))) return null;
  await store('readwrite', (s) => s.put(key, 'docs')).catch(() => {});
  return key;
}

export async function pageUrl(key, file) {
  const res = await fetch(`docs/${file}`);
  if (!res.ok) throw new Error(`${res.status}`);
  const data = await open(key, new Uint8Array(await res.arrayBuffer()));
  return URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }));
}
