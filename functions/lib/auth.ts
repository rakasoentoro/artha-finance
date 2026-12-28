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
  GOOGLE_CLIENT_ID?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  GEMINI_API_KEY?: string;
  SESSION_SECRET?: string;
  AUTH_PEPPER?: string;
  RP_ID?: string;
}

export interface PagesContext {
  request: Request;
  env: AuthEnv;
}

export interface SessionPayload {
  memberId: string;
  memberName: string;
  userId?: string;
  email?: string;
  familyId?: string;
  role?: 'owner' | 'member';
  sv?: number;
  iat: number;
  exp: number;
}

export interface FamilyRow {
  id: string;
  name: string;
  invite_code: string;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
  pin_hash: string | null;
  pin_salt: string | null;
  avatar_url: string | null;
  google_sub: string | null;
  family_id: string;
  member_id: string;
  role: 'owner' | 'member';
  session_version?: number;
  email_verified?: number;
  created_at: string;
  updated_at: string;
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
export const HOST_SESSION_COOKIE_NAME = '__Host-artha_session';
export const SESSION_DURATION_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const DEFAULT_FAMILY_ID = 'family-primary';
export const DEFAULT_FIREBASE_PROJECT_ID = 'artha-finance-b57c4';

const AUTH_CONFIG_ID = 'family-auth';
const DEFAULT_MAX_FAILED_ATTEMPTS = 6;
const DEFAULT_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const DUMMY_HASH_SALT = 'AAAAAAAAAAAAAAAAAAAAAA';
const DUMMY_EXPECTED_HASH = 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string | string[]>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    Vary: 'Origin, Sec-Fetch-Site',
  });

  if (extraHeaders) {
    for (const [key, val] of Object.entries(extraHeaders)) {
      if (Array.isArray(val)) {
        for (const item of val) {
          headers.append(key, item);
        }
      } else {
        headers.set(key, val);
      }
    }
  }

  return new Response(JSON.stringify(body), { status, headers });
}

/**
 * CSRF & Fetch Metadata Resource Isolation guard for state-mutating API endpoints.
 * Rejects cross-origin and cross-site/sibling-subdomain requests before auth checks.
 */
export function enforceSameOriginMutation(
  request: Request,
  options?: { requireJson?: boolean }
): Response | null {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('Origin');
  const secFetchSite = request.headers.get('Sec-Fetch-Site');

  if (!origin || origin !== expectedOrigin) {
    return jsonResponse({ error: 'Permintaan lintas domain ditolak demi keamanan.' }, 403);
  }

  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return jsonResponse({ error: 'Permintaan lintas situs ditolak demi keamanan.' }, 403);
  }

  const requireJson = options?.requireJson ?? true;
  if (requireJson) {
    const contentType = (request.headers.get('Content-Type') ?? '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return jsonResponse({ error: 'Format permintaan wajib berupa application/json.' }, 415);
    }
  }

  return null;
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
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function getRpConfig(
  request: Request,
  env?: AuthEnv
): { rpID: string; expectedOrigin: string; rpName: string } {
  const url = new URL(request.url);
  const configuredRpId = env?.RP_ID?.trim().toLowerCase();

  if (configuredRpId && url.hostname.toLowerCase() !== configuredRpId && url.hostname !== 'localhost') {
    throw new Error('Domain RP WebAuthn tidak sesuai konfigurasi.');
  }

  return {
    rpID: configuredRpId && url.hostname !== 'localhost' ? configuredRpId : url.hostname,
    expectedOrigin: url.origin,
    rpName: 'Artha Keluarga',
  };
}

const ensuredDbs = new WeakSet<D1DatabaseLike>();

export async function ensureAuthTables(db: D1DatabaseLike): Promise<void> {
  if (ensuredDbs.has(db)) return;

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
        session_user_id TEXT,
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
        locked_until INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS families (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        invite_code TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        pin_hash TEXT,
        pin_salt TEXT,
        avatar_url TEXT,
        google_sub TEXT,
        family_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'owner',
        session_version INTEGER NOT NULL DEFAULT 1,
        email_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .bind()
    .run();

  const userColsRes = await db.prepare('PRAGMA table_info(users)').bind().all<{ name: string }>();
  const existingUserCols = new Set((userColsRes.results ?? []).map((c) => c.name));
  const userAlterDefs: Array<{ name: string; sql: string }> = [
    { name: 'pin_hash', sql: 'ALTER TABLE users ADD COLUMN pin_hash TEXT' },
    { name: 'pin_salt', sql: 'ALTER TABLE users ADD COLUMN pin_salt TEXT' },
    { name: 'avatar_url', sql: 'ALTER TABLE users ADD COLUMN avatar_url TEXT' },
    { name: 'google_sub', sql: 'ALTER TABLE users ADD COLUMN google_sub TEXT' },
    { name: 'session_version', sql: 'ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1' },
    { name: 'email_verified', sql: 'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0' },
  ];

  for (const col of userAlterDefs) {
    if (!existingUserCols.has(col.name)) {
      try {
        await db.prepare(col.sql).bind().run();
      } catch {
        // Ignore duplicate-column races during concurrent cold starts
      }
    }
  }

  const chalColsRes = await db.prepare('PRAGMA table_info(auth_challenges)').bind().all<{ name: string }>();
  const existingChalCols = new Set((chalColsRes.results ?? []).map((c) => c.name));
  if (!existingChalCols.has('session_user_id')) {
    try {
      await db.prepare('ALTER TABLE auth_challenges ADD COLUMN session_user_id TEXT').bind().run();
    } catch {
      // Ignore duplicate-column race
    }
  }

  const attemptColsRes = await db.prepare('PRAGMA table_info(login_attempts)').bind().all<{ name: string }>();
  const existingAttemptCols = new Set((attemptColsRes.results ?? []).map((c) => c.name));
  if (!existingAttemptCols.has('updated_at')) {
    try {
      await db.prepare('ALTER TABLE login_attempts ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0').bind().run();
    } catch {
      // Ignore duplicate-column race
    }
  }

  await db.prepare('CREATE INDEX IF NOT EXISTS idx_users_family_id ON users(family_id)').bind().run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_users_member_id ON users(member_id)').bind().run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_passkey_member_id ON passkey_credentials(member_id)').bind().run();

  ensuredDbs.add(db);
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
      'INSERT OR IGNORE INTO family_auth_config (id, pin_hash, pin_salt, session_secret, updated_at) VALUES (?, NULL, NULL, ?, ?)'
    )
    .bind(AUTH_CONFIG_ID, sessionSecret, now)
    .run();

  const created = await db
    .prepare('SELECT id, pin_hash, pin_salt, session_secret, updated_at FROM family_auth_config WHERE id = ?')
    .bind(AUTH_CONFIG_ID)
    .first<AuthConfigRow>();

  return (
    created ?? {
      id: AUTH_CONFIG_ID,
      pin_hash: null,
      pin_salt: null,
      session_secret: sessionSecret,
      updated_at: now,
    }
  );
}

export async function resolveSessionSecret(db: D1DatabaseLike, env?: AuthEnv): Promise<string> {
  const envSecret = env?.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }
  const config = await getOrCreateAuthConfig(db);
  return config.session_secret;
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

async function derivePbkdf2Hash(secretInput: string, saltBytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secretInput),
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

  return bytesToBase64Url(new Uint8Array(derivedBits));
}

export async function hashPin(
  pin: string,
  saltBase64Url?: string,
  pepper?: string
): Promise<{ hash: string; salt: string }> {
  const saltBytes = saltBase64Url
    ? base64UrlToBytes(saltBase64Url)
    : (() => {
        const buf = new Uint8Array(new ArrayBuffer(16));
        crypto.getRandomValues(buf);
        return buf;
      })();

  const cleanPepper = pepper?.trim();
  if (cleanPepper) {
    const preHashed = await signHmac(pin, cleanPepper);
    const derived = await derivePbkdf2Hash(preHashed, saltBytes);
    return {
      hash: `v2$${derived}`,
      salt: bytesToBase64Url(saltBytes),
    };
  }

  const derived = await derivePbkdf2Hash(pin, saltBytes);
  return {
    hash: derived,
    salt: bytesToBase64Url(saltBytes),
  };
}

export async function verifyPinHash(
  pin: string,
  expectedHash: string,
  salt: string,
  pepper?: string
): Promise<boolean> {
  if (expectedHash.startsWith('v2$')) {
    const cleanPepper = pepper?.trim();
    if (!cleanPepper) return false;
    const { hash } = await hashPin(pin, salt, cleanPepper);
    return constantTimeEqual(hash, expectedHash);
  }
  const { hash } = await hashPin(pin, salt);
  return constantTimeEqual(hash, expectedHash);
}

/** Perform dummy PBKDF2 computation to equalize timing when account or PIN does not exist */
export async function performDummyVerify(input: string, pepper?: string): Promise<void> {
  await verifyPinHash(input, DUMMY_EXPECTED_HASH, DUMMY_HASH_SALT, pepper);
}

export async function createSessionCookie(
  request: Request,
  secret: string,
  memberId: string,
  memberName: string,
  extra?: {
    userId?: string;
    email?: string;
    familyId?: string;
    role?: 'owner' | 'member';
    sessionVersion?: number;
  }
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    memberId,
    memberName,
    userId: extra?.userId,
    email: extra?.email,
    familyId: extra?.familyId ?? DEFAULT_FAMILY_ID,
    role: extra?.role,
    sv: extra?.sessionVersion ?? 1,
    iat: nowSec,
    exp: nowSec + SESSION_DURATION_SECONDS,
  };
  const encodedPayload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signHmac(encodedPayload, secret);
  const token = `${encodedPayload}.${signature}`;
  const isHttps = new URL(request.url).protocol === 'https:';
  const cookieName = isHttps ? HOST_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME;

  const parts = [
    `${cookieName}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_DURATION_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookies(request: Request): string[] {
  const isHttps = new URL(request.url).protocol === 'https:';
  const cookies = [
    [
      `${SESSION_COOKIE_NAME}=`,
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      'Max-Age=0',
      ...(isHttps ? ['Secure'] : []),
    ].join('; '),
  ];
  if (isHttps) {
    cookies.push(
      [
        `${HOST_SESSION_COOKIE_NAME}=`,
        'HttpOnly',
        'Path=/',
        'SameSite=Lax',
        'Max-Age=0',
        'Secure',
      ].join('; ')
    );
  }
  return cookies;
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
  db: D1DatabaseLike,
  env?: AuthEnv
): Promise<{ valid: true; session: SessionPayload } | { valid: false }> {
  const token =
    getCookieValue(request, HOST_SESSION_COOKIE_NAME) ?? getCookieValue(request, SESSION_COOKIE_NAME);
  if (!token) return { valid: false };

  const dot = token.indexOf('.');
  if (dot <= 0) return { valid: false };
  const encodedPayload = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);

  await ensureAuthTables(db);
  const primarySecret = await resolveSessionSecret(db, env);
  let sigValid = constantTimeEqual(providedSig, await signHmac(encodedPayload, primarySecret));

  // Graceful fallback if SESSION_SECRET env was newly added after a D1 secret existed
  if (!sigValid && env?.SESSION_SECRET?.trim()) {
    const d1Config = await getOrCreateAuthConfig(db);
    sigValid = constantTimeEqual(providedSig, await signHmac(encodedPayload, d1Config.session_secret));
  }

  if (!sigValid) return { valid: false };

  try {
    const jsonStr = new TextDecoder().decode(base64UrlToBytes(encodedPayload));
    const payload = JSON.parse(jsonStr) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload.exp !== 'number' || payload.exp < nowSec) {
      return { valid: false };
    }

    // Server-side session revocation & live RBAC hydration
    if (payload.userId) {
      const dbUser = await db
        .prepare(
          'SELECT id, email, name, family_id, member_id, role, session_version FROM users WHERE id = ?'
        )
        .bind(payload.userId)
        .first<
          Pick<UserRow, 'id' | 'email' | 'name' | 'family_id' | 'member_id' | 'role' | 'session_version'>
        >();

      if (!dbUser) {
        return { valid: false };
      }

      const expectedVersion = dbUser.session_version ?? 1;
      const tokenVersion = payload.sv ?? 1;
      if (tokenVersion !== expectedVersion) {
        return { valid: false };
      }

      return {
        valid: true,
        session: {
          ...payload,
          userId: dbUser.id,
          email: dbUser.email,
          memberId: dbUser.member_id,
          memberName: dbUser.name,
          familyId: dbUser.family_id,
          role: dbUser.role === 'member' ? 'member' : 'owner',
          sv: expectedVersion,
        },
      };
    }

    return { valid: true, session: payload };
  } catch {
    return { valid: false };
  }
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  return 'local-client';
}

export interface RateLimitOptions {
  maxAttempts?: number;
  lockoutMs?: number;
  windowMs?: number;
}

export async function checkRateLimitByKey(
  key: string,
  db: D1DatabaseLike
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const row = await db
    .prepare('SELECT failed_count, locked_until FROM login_attempts WHERE ip_key = ?')
    .bind(key)
    .first<{ failed_count: number; locked_until: number }>();

  const now = Date.now();
  if (row && row.locked_until > now) {
    return { allowed: false, retryAfterSec: Math.ceil((row.locked_until - now) / 1000) };
  }
  return { allowed: true };
}

export async function recordFailedAttemptByKey(
  key: string,
  db: D1DatabaseLike,
  opts?: RateLimitOptions
): Promise<number> {
  const maxAttempts = opts?.maxAttempts ?? DEFAULT_MAX_FAILED_ATTEMPTS;
  const lockoutMs = opts?.lockoutMs ?? DEFAULT_LOCKOUT_MS;
  const windowMs = opts?.windowMs ?? DEFAULT_ATTEMPT_WINDOW_MS;
  const now = Date.now();
  const lockUntilTs = now + lockoutMs;
  const staleCutoff = now - windowMs;

  // Atomic SQLite UPSERT preventing concurrent read-modify-write race bypass
  await db
    .prepare(
      `INSERT INTO login_attempts (ip_key, failed_count, locked_until, updated_at)
       VALUES (?1, 1, CASE WHEN 1 >= ?2 THEN ?3 ELSE 0 END, ?4)
       ON CONFLICT(ip_key) DO UPDATE SET
         failed_count = CASE
           WHEN login_attempts.locked_until > ?4 THEN login_attempts.failed_count + 1
           WHEN login_attempts.updated_at < ?5 OR login_attempts.locked_until > 0 THEN 1
           ELSE login_attempts.failed_count + 1
         END,
         locked_until = CASE
           WHEN login_attempts.locked_until > ?4 THEN login_attempts.locked_until
           WHEN (
             CASE
               WHEN login_attempts.updated_at < ?5 OR login_attempts.locked_until > 0 THEN 1
               ELSE login_attempts.failed_count + 1
             END
           ) >= ?2 THEN ?3
           ELSE 0
         END,
         updated_at = ?4`
    )
    .bind(key, maxAttempts, lockUntilTs, now, staleCutoff)
    .run();

  const updated = await db
    .prepare('SELECT failed_count FROM login_attempts WHERE ip_key = ?')
    .bind(key)
    .first<{ failed_count: number }>();

  const count = updated?.failed_count ?? 1;
  return Math.max(0, maxAttempts - count);
}

export async function clearFailedAttemptsByKey(key: string, db: D1DatabaseLike): Promise<void> {
  await db.prepare('DELETE FROM login_attempts WHERE ip_key = ?').bind(key).run();
}

const WEAK_PINS = new Set([
  '000000',
  '111111',
  '222222',
  '333333',
  '444444',
  '555555',
  '666666',
  '777777',
  '888888',
  '999999',
  '123456',
  '234567',
  '345678',
  '456789',
  '567890',
  '012345',
  '654321',
  '543210',
  '987654',
  '112233',
  '121212',
  '123123',
  '000123',
]);

export function isValidSixDigitPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{6}$/.test(pin);
}

export function isWeakSixDigitPin(pin: string): boolean {
  return WEAK_PINS.has(pin) || /^(\d)\1{5}$/.test(pin);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // length 32 (256 % 32 === 0, zero modulo bias)

export function generateInviteCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `ARTH-${suffix}`;
}

export function makeEntityId(prefix: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${prefix}-${bytesToBase64Url(bytes).slice(0, 14)}`;
}

export async function hashPassword(
  password: string,
  saltBase64Url?: string,
  pepper?: string
): Promise<{ hash: string; salt: string }> {
  return hashPin(password, saltBase64Url, pepper);
}

export async function verifyPasswordHash(
  password: string,
  expectedHash: string,
  salt: string,
  pepper?: string
): Promise<boolean> {
  return verifyPinHash(password, expectedHash, salt, pepper);
}

export async function createUniqueFamily(
  db: D1DatabaseLike,
  name: string,
  fixedId?: string
): Promise<FamilyRow> {
  await ensureAuthTables(db);
  const now = new Date().toISOString();
  const id = fixedId ?? makeEntityId('fam');

  for (let attempt = 0; attempt < 6; attempt++) {
    const inviteCode = generateInviteCode();
    try {
      await db
        .prepare(
          'INSERT INTO families (id, name, invite_code, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(id, name, inviteCode, now, now)
        .run();
      return { id, name, invite_code: inviteCode, created_at: now, updated_at: now };
    } catch {
      // Retry on invite_code collision
    }
  }
  throw new Error('Gagal membuat kode undangan keluarga unik.');
}

export async function getOrCreateFamily(
  db: D1DatabaseLike,
  familyId: string,
  fallbackName = 'Keluarga Artha'
): Promise<FamilyRow> {
  await ensureAuthTables(db);
  const existing = await db
    .prepare('SELECT id, name, invite_code, created_at, updated_at FROM families WHERE id = ?')
    .bind(familyId)
    .first<FamilyRow>();

  if (existing) return existing;
  return createUniqueFamily(db, fallbackName, familyId);
}

export function validateStrongPassword(password: unknown): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Kata sandi minimal 8 karakter.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Kata sandi maksimal 128 karakter.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Kata sandi wajib mengandung minimal 1 huruf besar (A–Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Kata sandi wajib mengandung minimal 1 huruf kecil (a–z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Kata sandi wajib mengandung minimal 1 angka (0–9).' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Kata sandi wajib mengandung minimal 1 karakter khusus (mis. !@#$%^&*).' };
  }
  return { valid: true };
}

export async function getFamilyConnectedAccounts(
  db: D1DatabaseLike,
  familyId: string
): Promise<
  Array<{
    id: string;
    email: string;
    name: string;
    memberId: string;
    role: 'owner' | 'member';
    avatarUrl: string | null;
    createdAt: string;
  }>
> {
  await ensureAuthTables(db);
  const res = await db
    .prepare(
      'SELECT id, email, name, member_id, role, avatar_url, created_at FROM users WHERE family_id = ? ORDER BY created_at ASC'
    )
    .bind(familyId)
    .all<Pick<UserRow, 'id' | 'email' | 'name' | 'member_id' | 'role' | 'avatar_url' | 'created_at'>>();

  return (res.results ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    memberId: u.member_id,
    role: u.role === 'member' ? 'member' : 'owner',
    avatarUrl: u.avatar_url ?? null,
    createdAt: u.created_at,
  }));
}

// ============================================================================
// Cryptographic RS256 Google / Firebase JWT Verification via Public JWKS
// ============================================================================

interface GoogleJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  kty?: string;
  use?: string;
}

interface JwksCacheEntry {
  keys: Map<string, CryptoKey>;
  expiresAt: number;
}

const jwksCache = new Map<string, JwksCacheEntry>();

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_OAUTH_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

async function getVerificationKeyFromJwks(jwksUrl: string, kid: string): Promise<CryptoKey | null> {
  const now = Date.now();
  const cached = jwksCache.get(jwksUrl);
  if (cached && cached.expiresAt > now && cached.keys.has(kid)) {
    return cached.keys.get(kid) ?? null;
  }

  const res = await fetch(jwksUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const cacheControl = res.headers.get('Cache-Control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(6 * 3600, Math.max(60, Number(maxAgeMatch[1]))) * 1000 : 3600 * 1000;

  const data = (await res.json()) as { keys?: GoogleJwk[] };
  const keyMap = new Map<string, CryptoKey>();

  for (const jwk of data.keys ?? []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    try {
      const imported = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      keyMap.set(jwk.kid, imported);
    } catch {
      // Ignore unsupported JWK entries
    }
  }

  jwksCache.set(jwksUrl, { keys: keyMap, expiresAt: now + ttlMs });
  return keyMap.get(kid) ?? null;
}

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}

async function verifyRs256JwtPayload(
  jwt: string,
  jwksUrl: string
): Promise<Record<string, unknown> | null> {
  const segments = jwt.split('.');
  if (segments.length !== 3) return null;

  const [rawHeader, rawPayload, rawSignature] = segments;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;

  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(rawHeader))) as {
      alg?: string;
      kid?: string;
    };
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(rawPayload))) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const key = await getVerificationKeyFromJwks(jwksUrl, header.kid);
  if (!key) return null;

  let sigBytes: Uint8Array<ArrayBuffer>;
  try {
    sigBytes = base64UrlToBytes(rawSignature);
  } catch {
    return null;
  }

  const signedBytes = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, signedBytes);
  if (!ok) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;

  if (exp <= nowSec - 30 || iat <= 0 || iat > nowSec + 60) {
    return null;
  }

  return payload;
}

export async function verifyFirebaseGoogleIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedGoogleIdentity | null> {
  const payload = await verifyRs256JwtPayload(idToken, FIREBASE_JWKS_URL);
  if (!payload) return null;

  const expectedIss = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.aud !== expectedProjectId || payload.iss !== expectedIss) {
    return null;
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim() : '';
  const emailVerified = payload.email_verified === true;
  const firebaseClaim = payload.firebase as
    | { sign_in_provider?: string; identities?: Record<string, unknown[]> }
    | undefined;

  if (!sub || sub.length > 128 || !isValidEmail(email) || !emailVerified) {
    return null;
  }

  if (firebaseClaim?.sign_in_provider !== 'google.com') {
    return null;
  }

  const googleIds = firebaseClaim?.identities?.['google.com'];
  const googleProviderSub =
    Array.isArray(googleIds) && typeof googleIds[0] === 'string' && googleIds[0].trim()
      ? googleIds[0].trim()
      : sub;

  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const rawPic = typeof payload.picture === 'string' ? payload.picture.trim() : '';

  return {
    sub: googleProviderSub,
    email,
    emailVerified: true,
    name: rawName || email.split('@')[0],
    picture: rawPic.startsWith('https://') ? rawPic : null,
  };
}

export async function verifyGoogleOAuthIdToken(
  idToken: string,
  expectedClientId: string
): Promise<VerifiedGoogleIdentity | null> {
  const payload = await verifyRs256JwtPayload(idToken, GOOGLE_OAUTH_JWKS_URL);
  if (!payload) return null;

  if (
    payload.aud !== expectedClientId ||
    (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com')
  ) {
    return null;
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim() : '';
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

  if (!sub || !isValidEmail(email) || !emailVerified) {
    return null;
  }

  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const rawPic = typeof payload.picture === 'string' ? payload.picture.trim() : '';

  return {
    sub,
    email,
    emailVerified: true,
    name: rawName || email.split('@')[0],
    picture: rawPic.startsWith('https://') ? rawPic : null,
  };
}
