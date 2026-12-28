import 'webauthn-polyfills';

type PublicKeyCredentialWithModern = typeof PublicKeyCredential & {
  getClientCapabilities?: () => Promise<{
    conditionalGet?: boolean;
    passkeyPlatformAuthenticator?: boolean;
  }>;
  parseCreationOptionsFromJSON?: (options: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (options: unknown) => PublicKeyCredentialRequestOptions;
  signalUnknownCredential?: (opts: { rpId: string; credentialId: string }) => Promise<void>;
};

export async function detectPasskeySupport(): Promise<{
  supported: boolean;
  platformAvailable: boolean;
  conditionalGet: boolean;
}> {
  if (typeof window === 'undefined' || typeof window.PublicKeyCredential === 'undefined') {
    return { supported: false, platformAvailable: false, conditionalGet: false };
  }

  const pkc = window.PublicKeyCredential as PublicKeyCredentialWithModern;
  try {
    if (typeof pkc.getClientCapabilities === 'function') {
      const caps = await pkc.getClientCapabilities();
      const platform = Boolean(caps.passkeyPlatformAuthenticator);
      const conditional = Boolean(caps.conditionalGet);
      return {
        supported: platform || conditional,
        platformAvailable: platform,
        conditionalGet: conditional,
      };
    }
    const uvpa = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    return { supported: uvpa, platformAvailable: uvpa, conditionalGet: false };
  } catch {
    return { supported: false, platformAvailable: false, conditionalGet: false };
  }
}

export async function registerDevicePasskey(params: {
  memberId?: string;
  memberName?: string;
  deviceName?: string;
  promotion?: boolean;
}): Promise<{ ok: true } | { ok: false; cancelled?: boolean; error: string }> {
  const pkc = window.PublicKeyCredential as PublicKeyCredentialWithModern;
  if (!pkc || typeof pkc.parseCreationOptionsFromJSON !== 'function') {
    return { ok: false, error: 'Browser perangkat ini belum mendukung Passkey / Sidik Jari.' };
  }

  const optRes = await fetch('/api/auth/passkey/register-options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      promotion: Boolean(params.promotion),
    }),
  });

  if (!optRes.ok) {
    const errBody = (await optRes.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: errBody.error ?? 'Gagal menyiapkan pendaftaran Sidik Jari.' };
  }

  const creationOptionsJSON = (await optRes.json()) as { challenge: string; rp: { id: string } };
  const publicKey = pkc.parseCreationOptionsFromJSON(creationOptionsJSON);

  let credential: PublicKeyCredential | null = null;
  try {
    credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'InvalidStateError') {
      return { ok: false, error: 'Perangkat ini sudah terdaftar dengan Sidik Jari / Face ID.' };
    }
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Pendaftaran Sidik Jari dibatalkan.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Pastikan halaman dibuka melalui HTTPS resmi.' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal membuat passkey.' };
  }

  if (!credential || typeof credential.toJSON !== 'function') {
    return { ok: false, error: 'Browser tidak mengembalikan data passkey.' };
  }

  const encoded = credential.toJSON();
  const rpIdFromOptions = publicKey.rp.id ?? creationOptionsJSON.rp.id;

  try {
    const verifyRes = await fetch('/api/auth/passkey/register-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: encoded,
        challenge: creationOptionsJSON.challenge,
        deviceName: params.deviceName,
      }),
    });

    if (!verifyRes.ok) {
      if (typeof pkc.signalUnknownCredential === 'function' && rpIdFromOptions) {
        await pkc
          .signalUnknownCredential({ rpId: rpIdFromOptions, credentialId: encoded.id })
          .catch(() => {});
      }
      const errBody = (await verifyRes.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errBody.error ?? 'Verifikasi passkey gagal.' };
    }

    return { ok: true };
  } catch {
    if (typeof pkc.signalUnknownCredential === 'function' && rpIdFromOptions) {
      await pkc
        .signalUnknownCredential({ rpId: rpIdFromOptions, credentialId: encoded.id })
        .catch(() => {});
    }
    return { ok: false, error: 'Koneksi jaringan terputus saat memverifikasi passkey.' };
  }
}

export async function loginWithPasskey(): Promise<
  { ok: true; memberId: string; memberName: string } | { ok: false; cancelled?: boolean; error: string }
> {
  const pkc = window.PublicKeyCredential as PublicKeyCredentialWithModern;
  if (!pkc || typeof pkc.parseRequestOptionsFromJSON !== 'function') {
    return { ok: false, error: 'Browser belum mendukung login Sidik Jari / Passkey.' };
  }

  const optRes = await fetch('/api/auth/passkey/login-options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });

  if (!optRes.ok) {
    const errBody = (await optRes.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: errBody.error ?? 'Gagal memulai login Sidik Jari.' };
  }

  const requestOptionsJSON = (await optRes.json()) as { challenge: string; rpId?: string };
  const publicKey = pkc.parseRequestOptionsFromJSON(requestOptionsJSON);

  let credential: PublicKeyCredential | null = null;
  try {
    credential = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Verifikasi Sidik Jari dibatalkan.' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal membaca passkey.' };
  }

  if (!credential || typeof credential.toJSON !== 'function') {
    return { ok: false, error: 'Tidak ada kredensial passkey yang dipilih.' };
  }

  const encoded = credential.toJSON();
  const rpIdFromOptions = publicKey.rpId ?? requestOptionsJSON.rpId;

  try {
    const verifyRes = await fetch('/api/auth/passkey/login-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: encoded,
        challenge: requestOptionsJSON.challenge,
      }),
    });

    if (!verifyRes.ok) {
      // Trigger Signal API ONLY on explicit HTTP 404 (credential not found) per Modern Web Guidance
      if (verifyRes.status === 404 && typeof pkc.signalUnknownCredential === 'function' && rpIdFromOptions) {
        await pkc
          .signalUnknownCredential({ rpId: rpIdFromOptions, credentialId: encoded.id })
          .catch(() => {});
      }
      const errBody = (await verifyRes.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errBody.error ?? 'Verifikasi passkey ditolak.' };
    }

    const data = (await verifyRes.json()) as { memberId: string; memberName: string };
    return { ok: true, memberId: data.memberId, memberName: data.memberName };
  } catch {
    return { ok: false, error: 'Gagal menghubungi server verifikasi.' };
  }
}

let reauthAbortController: AbortController | null = null;

/**
 * Step-up WebAuthn verification strictly constrained to the signed-in user's credentials
 * for unlocking the mandatory Auto-Lock screen (per Modern Web Guidance passkey-reauthentication).
 */
export async function reauthWithPasskey(): Promise<
  { ok: true } | { ok: false; cancelled?: boolean; error: string }
> {
  if (typeof window === 'undefined' || typeof window.PublicKeyCredential === 'undefined') {
    return { ok: false, error: 'Browser belum mendukung verifikasi biometrik / WebAuthn.' };
  }

  const pkc = window.PublicKeyCredential as PublicKeyCredentialWithModern;
  if (!pkc || typeof pkc.parseRequestOptionsFromJSON !== 'function') {
    return { ok: false, error: 'Browser belum mendukung verifikasi Sidik Jari / Passkey.' };
  }

  if (reauthAbortController) {
    reauthAbortController.abort();
  }
  const controller = new AbortController();
  reauthAbortController = controller;

  let optRes: Response;
  try {
    optRes = await fetch('/api/auth/passkey/reauth-options', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Verifikasi biometrik dibatalkan.' };
    }
    return { ok: false, error: 'Gagal menghubungi server verifikasi. Gunakan PIN 6 digit.' };
  }

  if (!optRes.ok) {
    const errBody = (await optRes.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: errBody.error ?? 'Gagal memulai verifikasi biometrik.' };
  }

  const requestOptionsJSON = (await optRes.json()) as { challenge: string; rpId?: string };
  const publicKey = pkc.parseRequestOptionsFromJSON(requestOptionsJSON);

  let credential: PublicKeyCredential | null = null;
  try {
    credential = (await navigator.credentials.get({
      publicKey,
      signal: controller.signal,
    })) as PublicKeyCredential | null;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Verifikasi biometrik dibatalkan.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Biometrik membutuhkan konteks HTTPS atau localhost.' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal membaca biometrik.' };
  }

  if (!credential || typeof credential.toJSON !== 'function') {
    return { ok: false, error: 'Tidak ada kredensial biometrik yang dipilih.' };
  }

  const encoded = credential.toJSON();
  const rpIdFromOptions = publicKey.rpId ?? requestOptionsJSON.rpId;

  try {
    const verifyRes = await fetch('/api/auth/passkey/reauth-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: encoded,
        challenge: requestOptionsJSON.challenge,
      }),
    });

    if (!verifyRes.ok) {
      // Trigger Signal API ONLY on explicit HTTP 404 using server-provided rpId
      if (verifyRes.status === 404 && typeof pkc.signalUnknownCredential === 'function' && rpIdFromOptions) {
        await pkc
          .signalUnknownCredential({ rpId: rpIdFromOptions, credentialId: encoded.id })
          .catch(() => {});
      }
      const errBody = (await verifyRes.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errBody.error ?? 'Verifikasi biometrik ditolak.' };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Koneksi terputus saat memverifikasi biometrik. Gunakan PIN 6 digit.' };
  } finally {
    if (reauthAbortController === controller) {
      reauthAbortController = null;
    }
  }
}

