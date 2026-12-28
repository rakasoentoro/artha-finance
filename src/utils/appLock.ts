/**
 * Client-side Auto-Lock utilities:
 * - 5-minute away timeout persistence (visibilitychange + pagehide)
 * - Web Crypto API PBKDF2-SHA256 PIN hashing (never stores plaintext PIN)
 * - Strict PIN-before-Biometric dependency validation
 * - Local-mode WebAuthn platform authenticator registration & verification (HTTPS/localhost)
 *
 * All browser global accesses are guarded for SSR/hydration safety.
 */

export const AUTO_LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const LOCK_RECORDS_STORAGE_KEY = 'artha_lock_records_v1';
export const LOCK_STATE_STORAGE_KEY = 'artha_lock_state_v1';

const PBKDF2_ITERATIONS = 100000;

export interface LocalBiometricCredential {
  id: string;
  deviceName: string;
  registeredAt: number;
  lastUsedAt: number | null;
}

export interface UserLockRecord {
  pinHash: string;
  pinSalt: string;
  pinUpdatedAt: number;
  localBiometrics: LocalBiometricCredential[];
}

export interface PersistedLockState {
  userKey: string;
  locked: boolean;
  lastHiddenAt: number | null;
  lockedAt: number | null;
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

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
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

function hasBrowserStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readAllLockRecords(): Record<string, UserLockRecord> {
  if (!hasBrowserStorage()) return {};
  try {
    const raw = window.localStorage.getItem(LOCK_RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, UserLockRecord>;
    }
  } catch {
    // Ignore malformed storage
  }
  return {};
}

function writeAllLockRecords(records: Record<string, UserLockRecord>): void {
  if (!hasBrowserStorage()) return;
  try {
    window.localStorage.setItem(LOCK_RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota/restriction errors
  }
}

export async function hashPinWebCrypto(
  pin: string,
  saltBase64Url?: string
): Promise<{ hash: string; salt: string }> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Browser tidak mendukung Web Crypto API untuk mengamankan PIN (gunakan HTTPS atau localhost).');
  }

  const saltBytes = saltBase64Url
    ? base64UrlToBytes(saltBase64Url)
    : (() => {
        const buf = new Uint8Array(new ArrayBuffer(16));
        window.crypto.getRandomValues(buf);
        return buf;
      })();

  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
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

export async function verifyPinWebCrypto(
  pin: string,
  expectedHash: string,
  salt: string
): Promise<boolean> {
  if (!isValidSixDigitPin(pin) || !expectedHash || !salt) return false;
  try {
    const { hash } = await hashPinWebCrypto(pin, salt);
    return constantTimeEqual(hash, expectedHash);
  } catch {
    return false;
  }
}

export function getUserLockRecord(userKey: string): UserLockRecord | null {
  if (!userKey) return null;
  const all = readAllLockRecords();
  const rec = all[userKey];
  if (!rec || typeof rec.pinHash !== 'string' || typeof rec.pinSalt !== 'string') {
    return null;
  }
  return {
    pinHash: rec.pinHash,
    pinSalt: rec.pinSalt,
    pinUpdatedAt: typeof rec.pinUpdatedAt === 'number' ? rec.pinUpdatedAt : 0,
    localBiometrics: Array.isArray(rec.localBiometrics) ? rec.localBiometrics : [],
  };
}

export function hasLocalPin(userKey: string): boolean {
  const rec = getUserLockRecord(userKey);
  return Boolean(rec && rec.pinHash && rec.pinSalt);
}

export async function saveLocalPinHash(userKey: string, pin: string): Promise<void> {
  if (!isValidSixDigitPin(pin)) {
    throw new Error('PIN wajib berupa tepat 6 digit angka.');
  }
  const { hash, salt } = await hashPinWebCrypto(pin);
  const all = readAllLockRecords();
  const existing = all[userKey];
  all[userKey] = {
    pinHash: hash,
    pinSalt: salt,
    pinUpdatedAt: Date.now(),
    localBiometrics: Array.isArray(existing?.localBiometrics) ? existing.localBiometrics : [],
  };
  writeAllLockRecords(all);
}

export async function verifyLocalPin(userKey: string, pin: string): Promise<boolean> {
  const rec = getUserLockRecord(userKey);
  if (!rec) return false;
  return verifyPinWebCrypto(pin, rec.pinHash, rec.pinSalt);
}

export async function changeLocalPin(
  userKey: string,
  currentPin: string,
  newPin: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isValidSixDigitPin(currentPin)) {
    return { ok: false, error: 'PIN saat ini wajib berupa 6 digit angka.' };
  }
  if (!isValidSixDigitPin(newPin)) {
    return { ok: false, error: 'PIN baru wajib berupa 6 digit angka.' };
  }
  if (isWeakSixDigitPin(newPin)) {
    return {
      ok: false,
      error: 'PIN baru terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).',
    };
  }
  const valid = await verifyLocalPin(userKey, currentPin);
  if (!valid) {
    return { ok: false, error: 'PIN saat ini tidak sesuai.' };
  }
  await saveLocalPinHash(userKey, newPin);
  return { ok: true };
}

export function clearUserLockRecord(userKey: string): void {
  if (!userKey) return;
  const all = readAllLockRecords();
  if (!(userKey in all)) return;
  delete all[userKey];
  writeAllLockRecords(all);
}

export function listLocalBiometrics(userKey: string): LocalBiometricCredential[] {
  const rec = getUserLockRecord(userKey);
  return rec ? rec.localBiometrics : [];
}

export function deleteLocalBiometric(userKey: string, credentialId: string): void {
  const all = readAllLockRecords();
  const rec = all[userKey];
  if (!rec || !Array.isArray(rec.localBiometrics)) return;
  all[userKey] = {
    ...rec,
    localBiometrics: rec.localBiometrics.filter((b) => b.id !== credentialId),
  };
  writeAllLockRecords(all);
}

export function readPersistedLockState(): PersistedLockState | null {
  if (!hasBrowserStorage()) return null;
  try {
    const raw = window.localStorage.getItem(LOCK_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedLockState>;
    if (!parsed || typeof parsed.userKey !== 'string') return null;
    return {
      userKey: parsed.userKey,
      locked: Boolean(parsed.locked),
      lastHiddenAt: typeof parsed.lastHiddenAt === 'number' ? parsed.lastHiddenAt : null,
      lockedAt: typeof parsed.lockedAt === 'number' ? parsed.lockedAt : null,
    };
  } catch {
    return null;
  }
}

export function writePersistedLockState(next: PersistedLockState): void {
  if (!hasBrowserStorage()) return;
  try {
    window.localStorage.setItem(LOCK_STATE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/restriction errors
  }
}

export function clearPersistedLockState(): void {
  if (!hasBrowserStorage()) return;
  try {
    window.localStorage.removeItem(LOCK_STATE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isAwayTimeoutExceeded(lastHiddenAt: number | null, now = Date.now()): boolean {
  return lastHiddenAt !== null && now - lastHiddenAt > AUTO_LOCK_TIMEOUT_MS;
}

export function isWebAuthnSecureContext(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.isSecureContext) &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

function guessLocalDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Perangkat Ini';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android (Biometrik)';
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID / Touch ID)';
  if (/iPad/i.test(ua)) return 'iPad (Biometrik)';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac (Touch ID)';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  return 'Browser Perangkat';
}

function randomChallenge(byteLength = 32): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(byteLength));
  window.crypto.getRandomValues(buf);
  return buf;
}

let localBiometricAbortController: AbortController | null = null;

/**
 * Registers a platform WebAuthn credential for local-only mode (when cloud D1 backend is absent).
 * Strictly enforces that a 6-digit PIN hash already exists for the user.
 */
export async function registerLocalBiometric(
  userKey: string,
  displayName: string
): Promise<
  { ok: true; credential: LocalBiometricCredential } | { ok: false; cancelled?: boolean; error: string }
> {
  if (!hasLocalPin(userKey)) {
    return {
      ok: false,
      error: 'Buat PIN 6 digit terlebih dahulu sebelum mendaftarkan biometrik.',
    };
  }

  if (!isWebAuthnSecureContext()) {
    return {
      ok: false,
      error: 'Biometrik WebAuthn hanya tersedia pada HTTPS atau localhost di browser yang mendukung.',
    };
  }

  const existing = listLocalBiometrics(userKey);
  const excludeCredentials: PublicKeyCredentialDescriptor[] = existing.map((cred) => ({
    type: 'public-key',
    id: base64UrlToBytes(cred.id),
  }));

  const userIdBytes = new TextEncoder().encode(`artha-local:${userKey}`);
  const userIdBuf = new Uint8Array(new ArrayBuffer(userIdBytes.length));
  userIdBuf.set(userIdBytes);

  try {
    const created = (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(32),
        rp: { name: 'Artha Keuangan' },
        user: {
          id: userIdBuf,
          name: displayName || 'Pengguna Artha',
          displayName: displayName || 'Pengguna Artha',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
        excludeCredentials,
      },
    })) as PublicKeyCredential | null;

    if (!created) {
      return { ok: false, error: 'Browser tidak mengembalikan kredensial biometrik.' };
    }

    const credId = bytesToBase64Url(new Uint8Array(created.rawId));
    const entry: LocalBiometricCredential = {
      id: credId,
      deviceName: guessLocalDeviceName(),
      registeredAt: Date.now(),
      lastUsedAt: null,
    };

    const all = readAllLockRecords();
    const rec = all[userKey];
    if (!rec || !rec.pinHash || !rec.pinSalt) {
      return {
        ok: false,
        error: 'Buat PIN 6 digit terlebih dahulu sebelum mendaftarkan biometrik.',
      };
    }

    const deduped = (rec.localBiometrics ?? []).filter((b) => b.id !== credId);
    all[userKey] = {
      ...rec,
      localBiometrics: [entry, ...deduped],
    };
    writeAllLockRecords(all);

    return { ok: true, credential: entry };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'InvalidStateError') {
      return { ok: false, error: 'Biometrik pada perangkat ini sudah terdaftar.' };
    }
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Pendaftaran biometrik dibatalkan.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Pastikan halaman dibuka melalui HTTPS atau localhost.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mendaftarkan biometrik.',
    };
  }
}

/**
 * Verifies a local-mode platform WebAuthn credential to unlock the Auto-Lock screen.
 */
export async function verifyLocalBiometric(
  userKey: string
): Promise<{ ok: true } | { ok: false; cancelled?: boolean; error: string }> {
  if (!hasLocalPin(userKey)) {
    return { ok: false, error: 'PIN 6 digit belum dibuat.' };
  }

  const credentials = listLocalBiometrics(userKey);
  if (credentials.length === 0) {
    return { ok: false, error: 'Belum ada biometrik terdaftar pada perangkat ini.' };
  }

  if (!isWebAuthnSecureContext()) {
    return { ok: false, error: 'Biometrik WebAuthn hanya tersedia pada HTTPS atau localhost.' };
  }

  if (localBiometricAbortController) {
    localBiometricAbortController.abort();
  }
  const controller = new AbortController();
  localBiometricAbortController = controller;

  const allowCredentials: PublicKeyCredentialDescriptor[] = credentials.map((cred) => ({
    type: 'public-key',
    id: base64UrlToBytes(cred.id),
  }));

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(32),
        allowCredentials,
        userVerification: 'required',
        timeout: 60000,
      },
      signal: controller.signal,
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, error: 'Verifikasi biometrik tidak mengembalikan kredensial.' };
    }

    const usedId = bytesToBase64Url(new Uint8Array(assertion.rawId));
    const all = readAllLockRecords();
    const rec = all[userKey];
    const match = rec?.localBiometrics?.find((b) => b.id === usedId);
    if (!match || !rec) {
      return { ok: false, error: 'Kredensial biometrik tidak cocok. Gunakan PIN 6 digit.' };
    }

    all[userKey] = {
      ...rec,
      localBiometrics: rec.localBiometrics.map((b) =>
        b.id === usedId ? { ...b, lastUsedAt: Date.now() } : b
      ),
    };
    writeAllLockRecords(all);

    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Verifikasi biometrik dibatalkan.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Pastikan halaman dibuka melalui HTTPS atau localhost.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Verifikasi biometrik gagal.',
    };
  } finally {
    if (localBiometricAbortController === controller) {
      localBiometricAbortController = null;
    }
  }
}
