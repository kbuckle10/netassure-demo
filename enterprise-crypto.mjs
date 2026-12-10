// Pure crypto primitive. Does not enable public Enterprise imports.
const FORMAT = 'netassure-enterprise-v1';
const MAX_BYTES = 4 * 1024 * 1024;
function decode(value, max, exact = false) {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error('Invalid envelope');
  const raw = atob(value);
  if (raw.length > max || (exact && raw.length !== max)) throw new Error('Invalid envelope');
  return Uint8Array.from(raw, ch => ch.charCodeAt(0));
}
export async function decryptEnvelope(envelope, passphrase) {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope) || Object.keys(envelope).sort().join(',') !== 'ciphertext,format,nonce,salt' || envelope.format !== FORMAT) throw new Error('Invalid envelope');
  if (typeof passphrase !== 'string' || [...passphrase].length < 20 || [...passphrase].length > 256) throw new Error('Invalid passphrase');
  const salt = decode(envelope.salt, 16, true), iv = decode(envelope.nonce, 12, true), ciphertext = decode(envelope.ciphertext, MAX_BYTES + 16);
  if (ciphertext.length <= 16) throw new Error('Invalid envelope');
  const encoder = new TextEncoder();
  const secret = encoder.encode(passphrase);
  try {
    const material = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'}, material, {name:'AES-GCM',length:256}, false, ['decrypt']);
    const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(FORMAT),tagLength:128}, key, ciphertext);
    return new Uint8Array(plaintext);
  } catch { throw new Error('Unable to decrypt enterprise envelope'); }
  finally { secret.fill(0); }
}
