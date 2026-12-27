import { verifyRegistrationResponse } from '@simplewebauthn/server';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import {
  bytesToBase64Url,
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../../lib/auth';

interface ChallengeRow {
  challenge: string;
  member_id: string;
  member_name: string;
  expected_uv: string;
  expires_at: number;
}

function guessDeviceName(ua: string | null): string {
  if (!ua) return 'Perangkat Keluarga';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  return 'Browser Perangkat';
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      credential?: RegistrationResponseJSON;
      challenge?: string;
      deviceName?: string;
    };

    if (!body?.credential || !body?.challenge) {
      return jsonResponse({ error: 'Data pendaftaran passkey tidak lengkap.' }, 400);
    }

    const challengeRow = await db
      .prepare("SELECT challenge, member_id, member_name, expected_uv, expires_at FROM auth_challenges WHERE challenge = ? AND type = 'register'")
      .bind(body.challenge)
      .first<ChallengeRow>();

    if (!challengeRow || challengeRow.expires_at < Date.now()) {
      return jsonResponse({ error: 'Sesi pendaftaran passkey kedaluwarsa. Coba lagi.' }, 400);
    }

    // Consume challenge immediately to prevent replay
    await db.prepare('DELETE FROM auth_challenges WHERE challenge = ?').bind(body.challenge).run();

    const { rpID, expectedOrigin } = getRpConfig(context.request);

    const verification = await verifyRegistrationResponse({
      response: body.credential,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserPresence: true,
      // Matches userVerification: 'preferred' per Modern Web Guidance
      requireUserVerification: challengeRow.expected_uv === 'required',
    });

    if (!verification.verified || !verification.registrationInfo) {
      return jsonResponse({ error: 'Verifikasi passkey gagal.' }, 400);
    }

    const { credential, credentialDeviceType, credentialBackedUp, aaguid } =
      verification.registrationInfo;

    const publicKeyBase64Url = bytesToBase64Url(credential.publicKey);
    const transportsJson = JSON.stringify(credential.transports ?? []);
    const deviceLabel =
      (body.deviceName && body.deviceName.trim()) ||
      `${guessDeviceName(context.request.headers.get('User-Agent'))} (${challengeRow.member_name})`;
    const now = Date.now();

    await db
      .prepare(
        `INSERT INTO passkey_credentials (
          id, member_id, member_name, credential_public_key, credential_type,
          credential_device_type, credential_backed_up, aaguid, device_name,
          transports, counter, registered_at, last_used_at
        ) VALUES (?, ?, ?, ?, 'public-key', ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
      .bind(
        credential.id,
        challengeRow.member_id,
        challengeRow.member_name,
        publicKeyBase64Url,
        credentialDeviceType,
        credentialBackedUp ? 1 : 0,
        aaguid ?? '',
        deviceLabel,
        transportsJson,
        credential.counter,
        now
      )
      .run();

    return jsonResponse({
      ok: true,
      passkey: {
        id: credential.id,
        memberId: challengeRow.member_id,
        memberName: challengeRow.member_name,
        deviceName: deviceLabel,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        registeredAt: now,
        lastUsedAt: null,
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memverifikasi passkey.' },
      400
    );
  }
};
