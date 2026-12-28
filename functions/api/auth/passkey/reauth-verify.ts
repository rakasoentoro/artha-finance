import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, AuthenticatorTransport } from '@simplewebauthn/server';
import {
  base64UrlToBytes,
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  enforceSameOriginMutation,
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  recordFailedAttemptByKey,
  verifySession,
  type PagesContext,
  type PasskeyRow,
} from '../../../lib/auth';

interface ReauthChallengeRow {
  challenge: string;
  member_id: string;
  session_user_id: string | null;
  expected_uv: string;
  expires_at: number;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.memberId) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const sessionOwnerKey = sessionRes.session.userId ?? sessionRes.session.memberId;
    const rateKey = `pk-reauth:${sessionOwnerKey}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      return jsonResponse(
        { error: 'Terlalu banyak percobaan biometrik gagal. Gunakan PIN atau coba lagi sebentar.' },
        429
      );
    }

    const body = (await context.request.json().catch(() => ({}))) as {
      credential?: AuthenticationResponseJSON;
      challenge?: string;
    };

    if (!body?.credential?.id || typeof body.challenge !== 'string' || !body.challenge) {
      return jsonResponse({ error: 'Data verifikasi biometrik tidak lengkap.' }, 400);
    }

    const challengeRow = await db
      .prepare(
        "SELECT challenge, member_id, session_user_id, expected_uv, expires_at FROM auth_challenges WHERE challenge = ? AND type = 'reauth'"
      )
      .bind(body.challenge)
      .first<ReauthChallengeRow>();

    if (!challengeRow || challengeRow.expires_at < Date.now()) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 10 });
      return jsonResponse({ error: 'Sesi verifikasi biometrik kedaluwarsa. Coba lagi.' }, 400);
    }

    // Consume challenge immediately to prevent replay
    await db.prepare('DELETE FROM auth_challenges WHERE challenge = ?').bind(body.challenge).run();

    if (
      challengeRow.member_id !== sessionRes.session.memberId ||
      (challengeRow.session_user_id && challengeRow.session_user_id !== sessionOwnerKey)
    ) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 10 });
      return jsonResponse({ error: 'Sesi verifikasi biometrik tidak cocok dengan akun aktif.' }, 403);
    }

    const stored = await db
      .prepare('SELECT * FROM passkey_credentials WHERE id = ?')
      .bind(body.credential.id)
      .first<PasskeyRow>();

    // Explicit HTTP 404 when credential is missing so client can invoke Signal API
    if (!stored) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 10 });
      return jsonResponse({ error: 'Biometrik tidak ditemukan atau sudah dicabut.' }, 404);
    }

    // Strictly verify credential belongs to the currently authenticated user
    if (stored.member_id !== sessionRes.session.memberId) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 10 });
      return jsonResponse({ error: 'Kredensial biometrik bukan milik akun yang sedang aktif.' }, 403);
    }

    let transports: AuthenticatorTransport[] | undefined;
    try {
      const parsed = JSON.parse(stored.transports) as AuthenticatorTransport[];
      if (Array.isArray(parsed) && parsed.length > 0) transports = parsed;
    } catch {
      // Ignore malformed transports
    }

    const { rpID, expectedOrigin } = getRpConfig(context.request, context.env);

    const verification = await verifyAuthenticationResponse({
      response: body.credential,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      credential: {
        id: stored.id,
        publicKey: base64UrlToBytes(stored.credential_public_key),
        counter: stored.counter,
        transports,
      },
      requireUserVerification: challengeRow.expected_uv === 'required',
    });

    if (!verification.verified) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 10 });
      return jsonResponse({ error: 'Verifikasi Sidik Jari / Face ID gagal.' }, 401);
    }

    await clearFailedAttemptsByKey(rateKey, db);

    await db
      .prepare('UPDATE passkey_credentials SET counter = ?, last_used_at = ? WHERE id = ?')
      .bind(verification.authenticationInfo.newCounter, Date.now(), stored.id)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[passkey/reauth-verify] error:', err);
    return jsonResponse({ error: 'Gagal memverifikasi biometrik.' }, 400);
  }
};
