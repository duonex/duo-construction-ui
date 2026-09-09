// Cryptographic utilities for password hashing and JWT token generation

const JWT_SECRET = 'cpr-construction-erp-secret-key-2026';

// Helper for Base64 URL encoding
function base64UrlEncode(str: string): string {
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

// Helper for Base64 URL decoding
function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return decodeURIComponent(escape(atob(base64)));
}

// Simple synchronous hashing for JWT signature validation
function createSignature(headerEncoded: string, payloadEncoded: string, secret: string): string {
  const data = `${headerEncoded}.${payloadEncoded}`;
  let hash = 0;
  const combined = data + secret;
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return base64UrlEncode(hash.toString(16));
}

/**
 * Hash a password using SHA-256 (Web Crypto API).
 */
export async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sign a payload and return a mock JWT token.
 */
export function signToken(payload: object): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const headerEncoded = base64UrlEncode(JSON.stringify(header));
  
  // Set default expiration: 2 hours from now
  const exp = Math.floor(Date.now() / 1000) + 7200;
  const payloadWithExp = { ...payload, exp };
  const payloadEncoded = base64UrlEncode(JSON.stringify(payloadWithExp));
  
  const signature = createSignature(headerEncoded, payloadEncoded, JWT_SECRET);
  return `${headerEncoded}.${payloadEncoded}.${signature}`;
}

/**
 * Verify a mock JWT token and return its payload.
 * Throws an error if signature is invalid or token is expired.
 */
export function verifyToken(token: string): any {
  if (!token) throw new Error('Token is empty');
  
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');
  
  const [headerEncoded, payloadEncoded, signature] = parts;
  const expectedSignature = createSignature(headerEncoded, payloadEncoded, JWT_SECRET);
  
  if (signature !== expectedSignature) {
    throw new Error('Invalid signature');
  }
  
  const payload = JSON.parse(base64UrlDecode(payloadEncoded));
  
  // Check expiration
  const currentTimestamp = Math.floor(Date.now() / 1000);
  if (payload.exp && currentTimestamp > payload.exp) {
    throw new Error('Token expired');
  }
  
  return payload;
}

/**
 * Decodes a token's payload without verifying its signature.
 * Useful for synchronous reads when signature was already verified.
 */
export function decodeTokenPayload(token: string): any {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(base64UrlDecode(parts[1]));
  } catch {
    return null;
  }
}
