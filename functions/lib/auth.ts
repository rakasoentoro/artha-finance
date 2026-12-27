export interface D1PreparedStatementLike {
  bind(...values: unknown[]): {
    first<T = unknown>(): Promise<T | null>;
    all<T = unknown>(): Promise<{ results?: T[] }>;
    run(): Promise<{ meta?: { changes?: number } }>;
  };
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface AuthEnv {
  DB?: D1DatabaseLike;
}

export interface PagesContext {
  request: Request;
  env: AuthEnv;
}

export interface SessionPayload {
  memberId: string;
  memberName: string;
  iat: number;
  exp: number;
}

export interface AuthConfigRow {
  id: string;
  pin_hash: string | null;
  pin_salt: string | null;
  session_secret: string;
  updated_at: string;
}

export interface PasskeyRow {
  id: string;
  member_id: string;
  member_name: string;
  credential_public_key: string;
  credential_type: 'public-key';
  credential_device_type: 'singleDevice' | 'multiDevice';
  credential_backed_up: number;
  aaguid: string;
  device_name: string;
  transports: string;
  counter: number;
  registered_at: number;
  last_used_at: number | null;
}

export const SESSION_COOKIE_NAME = 'artha_session';
export const SESSION_DURATION_SECONDS = 90 * 24 * 60 * 60; // 90 days
const AUTH_CONFIG_ID = 'family-auth';
const MAX_FAILED_ATTEMPTS = 6;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getRpConfig(request: Request): { rpID: string; expectedOrigin: string; rpName: string } {
  const url = new URL(request.url);
  return {
    rpID: url.hostname,
    expectedOrigin: url.origin,
    rpName: 'Artha Keluarga',
  };
}

export async function ensureAuthTables(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS family_auth_config (
        id TEXT PRIMARY KEY,
        pin_hash TEXT,
        pin_salt TEXT,
        session_secret TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS auth_challenges (
        challenge TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        member_id TEXT,
        member_name TEXT,
        expected_uv TEXT NOT NULL DEFAULT 'preferred',
        expires_at INTEGER NOT NULL
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS passkey_credentials (
        id TEXT PRIMARY KEY,
        member_id TEXT NOT NULL,
        member_name TEXT NOT NULL,
        credential_public_key TEXT NOT NULL,
        credential_type TEXT NOT NULL DEFAULT 'public-key',
        credential_device_type TEXT NOT NULL DEFAULT 'multiDevice',
        credential_backed_up INTEGER NOT NULL DEFAULT 0,
        aaguid TEXT NOT NULL DEFAULT '',
        device_name TEXT NOT NULL,
        transports TEXT NOT NULL DEFAULT '[]',
        counter INTEGER NOT NULL DEFAULT 0,
        registered_at INTEGER NOT NULL,
        last_used_at INTEGER
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS login_attempts (
        ip_key TEXT PRIMARY KEY,
        failed_count INTEGER NOT NULL DEFAULT 0,
        locked_until INTEGER NOT NULL DEFAULT 0
      )`
    )
    .bind()
    .run();
}

export async function getOrCreateAuthConfig(db: D1DatabaseLike): Promise<AuthConfigRow> {
  await ensureAuthTables(db);
  const existing = await db
    .prepare('SELECT id, pin_hash, pin_salt, session_secret, updated_at FROM family_auth_config WHERE id = ?')
    .bind(AUTH_CONFIG_ID)
    .first<AuthConfigRow>();

  if (existing) return existing;

  const secretBytes = new Uint8Array(32);
  crypto.getRandomValues(secretBytes);
  const sessionSecret = bytesToBase64Url(secretBytes);
  const now = new Date().toISOString();

  await db
    .prepare(
      'INSERT INTO family_auth_config (id, pin_hash, pin_salt, session_secret, updated_at) VALUES (?, NULL, NULL, ?, ?)'
    )
    .bind(AUTH_CONFIG_ID, sessionSecret, now)
    .run();

  return {
    id: AUTH_CONFIG_ID,
    pin_hash: null,
    pin_salt: null,
    session_secret: sessionSecret,
    updated_at: now,
  };
}

export async function hashPin(pin: string, saltBase64Url?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = saltBase64Url
    ? base64UrlToBytes(saltBase64Url)
    : (() => {
        const buf = new Uint8Array(16);
        crypto.getRandomValues(buf);
        return buf;
      })();

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hash: bytesToBase64Url(new Uint8Array(derivedBits)),
    salt: bytesToBase64Url(saltBytes),
  };
}

export async function verifyPinHash(pin: string, expectedHash: string, salt: string): Promise<boolean> {
  const { hash } = await hashPin(pin, salt);
  return constantTimeEqual(hash, expectedHash);
}

async function signHmac(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return bytesToBase64Url(new Uint8Array(sig));
}

export async function createSessionCookie(
  request: Request,
  secret: string,
  memberId: string,
  memberName: string
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    memberId,
    memberName,
    iat: nowSec,
    exp: nowSec + SESSION_DURATION_SECONDS,
  };
  const encodedPayload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signHmac(encodedPayload, secret);
  const token = `${encodedPayload}.${signature}`;
  const isHttps = new URL(request.url).protocol === 'https:';

  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_DURATION_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function getCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) return pair.slice(idx + 1).trim();
  }
  return null;
}

export async function verifySession(
  request: Request,
  db: D1DatabaseLike
): Promise<{ valid: true; session: SessionPayload } | { valid: false }> {
  const token = getCookieValue(request, SESSION_COOKIE_NAME);
  if (!token) return { valid: false };

  const dot = token.indexOf('.');
  if (dot <= 0) return { valid: false };
  const encodedPayload = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);

  const config = await getOrCreateAuthConfig(db);
  const expectedSig = await signHmac(encodedPayload, config.session_secret);
  if (!constantTimeEqual(providedSig, expectedSig)) return { valid: false };

  try {
    const jsonStr = new TextDecoder().decode(base64UrlToBytes(encodedPayload));
    const payload = JSON.parse(jsonStr) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || !payload.exp || payload.exp < nowSec) return { valid: false };
    return { valid: true, session: payload };
  } catch {
    return { valid: false };
  }
}

export async function checkRateLimit(
  request: Request,
  db: D1DatabaseLike
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const row = await db
    .prepare('SELECT failed_count, locked_until FROM login_attempts WHERE ip_key = ?')
    .bind(ip)
    .first<{ failed_count: number; locked_until: number }>();

  const now = Date.now();
  if (row && row.locked_until > now) {
    return { allowed: false, retryAfterSec: Math.ceil((row.locked_until - now) / 1000) };
  }
  return { allowed: true };
}

export async function recordFailedAttempt(request: Request, db: D1DatabaseLike): Promise<number> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const now = Date.now();
  const row = await db
    .prepare('SELECT failed_count, locked_until FROM login_attempts WHERE ip_key = ?')
    .bind(ip)
    .first<{ failed_count: number; locked_until: number }>();

  const prevCount = row && row.locked_until <= now ? row.failed_count : 0;
  const nextCount = prevCount + 1;
  const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;

  await db
    .prepare(
      `INSERT INTO login_attempts (ip_key, failed_count, locked_until)
       VALUES (?, ?, ?)
       ON CONFLICT(ip_key) DO UPDATE SET failed_count = excluded.failed_count, locked_until = excluded.locked_until`
    )
    .bind(ip, nextCount, lockedUntil)
    .run();

  return Math.max(0, MAX_FAILED_ATTEMPTS - nextCount);
}

export async function clearFailedAttempts(request: Request, db: D1DatabaseLike): Promise<void> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  await db.prepare('DELETE FROM login_attempts WHERE ip_key = ?').bind(ip).run();
}

export function isValidSixDigitPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{6}$/.test(pin);
}
