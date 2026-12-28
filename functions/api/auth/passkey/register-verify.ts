import { verifyRegistrationResponse } from '@simplewebauthn/server';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import {
  bytesToBase64Url,
  enforceSameOriginMutation,
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
  type UserRow,
} from '../../../lib/auth';

interface ChallengeRow {
  challenge: string;
  member_id: string;
  member_name: string;
  session_user_id: string | null;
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
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.memberId) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    if (sessionRes.session.userId) {
      const userRow = await db
        .prepare('SELECT pin_hash, pin_salt FROM users WHERE id = ?')
        .bind(sessionRes.session.userId)
        .first<Pick<UserRow, 'pin_hash' | 'pin_salt'>>();
      if (!userRow?.pin_hash || !userRow?.pin_salt) {
        return jsonResponse(
          { error: 'Buat PIN 6 digit terlebih dahulu sebelum mendaftarkan biometrik.' },
          400
        );
      }
    }

    const body = (await context.request.json()) as {
      credential?: RegistrationResponseJSON;
      challenge?: string;
      deviceName?: string;
    };

    if (!body?.credential || typeof body.challenge !== 'string' || !body.challenge) {
      return jsonResponse({ error: 'Data pendaftaran passkey tidak lengkap.' }, 400);
    }

    const challengeRow = await db
      .prepare(
        "SELECT challenge, member_id, member_name, session_user_id, expected_uv, expires_at FROM auth_challenges WHERE challenge = ? AND type = 'register'"
      )
      .bind(body.challenge)
      .first<ChallengeRow>();

    if (!challengeRow || challengeRow.expires_at < Date.now()) {
      return jsonResponse({ error: 'Sesi pendaftaran passkey kedaluwarsa. Coba lagi.' }, 400);
    }

    // Consume challenge immediately to prevent replay
    await db.prepare('DELETE FROM auth_challenges WHERE challenge = ?').bind(body.challenge).run();

    // Verify challenge belongs to the same authenticated user/member who initiated it
    const sessionOwnerKey = sessionRes.session.userId ?? sessionRes.session.memberId;
    if (
      challengeRow.member_id !== sessionRes.session.memberId ||
      (challengeRow.session_user_id && challengeRow.session_user_id !== sessionOwnerKey)
    ) {
      return jsonResponse({ error: 'Sesi pendaftaran passkey tidak cocok dengan akun aktif.' }, 403);
    }

    const { rpID, expectedOrigin } = getRpConfig(context.request, context.env);

    const verification = await verifyRegistrationResponse({
      response: body.credential,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserPresence: true,
      requireUserVerification: challengeRow.expected_uv === 'required',
    });

    if (!verification.verified || !verification.registrationInfo) {
      return jsonResponse({ error: 'Verifikasi passkey gagal.' }, 400);
    }

    const { credential, credentialDeviceType, credentialBackedUp, aaguid } =
      verification.registrationInfo;

    const publicKeyBase64Url = bytesToBase64Url(credential.publicKey);
    const transportsJson = JSON.stringify(credential.transports ?? []);
    const customLabel = typeof body.deviceName === 'string' ? body.deviceName.trim().slice(0, 64) : '';
    const deviceLabel =
      customLabel ||
      `${guessDeviceName(context.request.headers.get('User-Agent'))} (${challengeRow.member_name})`.slice(0, 64);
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
    console.error('[passkey/register-verify] error:', err);
    return jsonResponse({ error: 'Gagal memverifikasi pendaftaran passkey.' }, 400);
  }
};
