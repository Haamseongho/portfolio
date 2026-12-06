const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const unhex = value => Uint8Array.from(value.match(/.{2}/g) || [], byte => parseInt(byte, 16));
export const SESSION_TTL = 8 * 60 * 60 * 1000;
export const LOGIN_WINDOW = 15 * 60 * 1000;
export const MAX_FAILURES = 5;
export async function digest(value) { return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value))); }
export function randomToken() { return hex(crypto.getRandomValues(new Uint8Array(32))); }
export function parsePasswordHash(value) {
  try {
    const parsed = JSON.parse(value);
    if (parsed.algorithm !== 'PBKDF2-SHA256' || parsed.iterations !== 100000 || !/^[a-f0-9]{32}$/.test(parsed.salt) || !/^[a-f0-9]{64}$/.test(parsed.hash)) return null;
    return parsed;
  } catch { return null; }
}
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2', salt:unhex(salt), iterations:100000, hash:'SHA-256'}, key, 256));
}
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) throw new Error('관리자 비밀번호는 12~1024자여야 합니다.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return JSON.stringify({algorithm:'PBKDF2-SHA256', iterations:100000, salt, hash:await derive(password,salt)});
}
export async function verifyPassword(password, encoded) {
  const record = parsePasswordHash(encoded);
  if (!record || typeof password !== 'string' || password.length > 1024) return false;
  const candidate = await derive(password, record.salt);
  let difference = 0;
  for (let i=0;i<record.hash.length;i++) difference |= candidate.charCodeAt(i) ^ record.hash.charCodeAt(i);
  return difference === 0;
}
