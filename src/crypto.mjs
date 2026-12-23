const encoder = new TextEncoder();
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function randomToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

/**
 * A plain hash of a 6-digit PIN can be reversed by trying every PIN, so PINs are
 * stored as an HMAC with a random key, which the Gate makes and keeps.
 */
export async function hmac(key, text) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(text)));
}
