// A stamp for each line that passed the check. The voices only read out our written lines and stamped ones,
// so nobody can have them say something else at our cost.
const encode = (text: string) => new TextEncoder().encode(text);

const keyFrom = (secret: string) =>
  crypto.subtle.importKey('raw', encode(`stamp ${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function stamp(secret: string, line: string) {
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', await keyFrom(secret), encode(line)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function isStamped(secret: string, line: string, hex: string) {
  if (!/^[0-9a-f]{64}$/.test(hex)) return false;
  const bytes = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
  return crypto.subtle.verify('HMAC', await keyFrom(secret), bytes, encode(line));
}
