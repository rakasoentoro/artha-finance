import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, AuthenticatorTransport } from '@simplewebauthn/server';
import {
  base64UrlToBytes,
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  getRpConfig,
  jsonResponse,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  type PagesContext,
  type PasskeyRow,
} from '../../../lib/auth';

interface ChallengeRow {
  challenge: string;
  expected_uv: string;
  expires_at: number;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const ip = getClientIp(context.request);
    const rateKey = `pk-verify:ip:${ip}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      return jsonResponse({ error: 'Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit.' }, 429);
    }

    const body = (await context.request.json()) as {
      credential?: AuthenticationResponseJSON;
      challenge?: string;
    };

    if (!body?.credential?.id || typeof body.challenge !== 'string' || !body.challenge) {
      return jsonResponse({ error: 'Data verifikasi passkey tidak lengkap.' }, 400);
    }

    const challengeRow = await db
      .prepare(
        "SELECT challenge, expected_uv, expires_at FROM auth_challenges WHERE challenge = ? AND type = 'login'"
      )
      .bind(body.challenge)
      .first<ChallengeRow>();

    if (!challengeRow || challengeRow.expires_at < Date.now()) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 15 });
      return jsonResponse({ error: 'Sesi login passkey kedaluwarsa. Coba lagi.' }, 400);
    }

    await db.prepare('DELETE FROM auth_challenges WHERE challenge = ?').bind(body.challenge).run();

    const stored = await db
      .prepare('SELECT * FROM passkey_credentials WHERE id = ?')
      .bind(body.credential.id)
      .first<PasskeyRow>();

    // Explicit HTTP 404 when credential is not found so client can invoke Signal API
    if (!stored) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 15 });
      return jsonResponse({ error: 'Passkey tidak ditemukan atau sudah dicabut.' }, 404);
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
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 15 });
      return jsonResponse({ error: 'Verifikasi Sidik Jari / Face ID gagal.' }, 401);
    }

    await clearFailedAttemptsByKey(rateKey, db);

    await db
      .prepare('UPDATE passkey_credentials SET counter = ?, last_used_at = ? WHERE id = ?')
      .bind(verification.authenticationInfo.newCounter, Date.now(), stored.id)
      .run();

    const secret = await resolveSessionSecret(db, context.env);
    const matchedUser = await db
      .prepare(
        'SELECT id, email, name, family_id, member_id, role, session_version FROM users WHERE member_id = ?'
      )
      .bind(stored.member_id)
      .first<{
        id: string;
        email: string;
        name: string;
        family_id: string;
        member_id: string;
        role: string;
        session_version?: number;
      }>();

    const cookie = await createSessionCookie(
      context.request,
      secret,
      matchedUser?.member_id ?? stored.member_id,
      matchedUser?.name ?? stored.member_name,
      matchedUser
        ? {
            userId: matchedUser.id,
            email: matchedUser.email,
            familyId: matchedUser.family_id,
            role: matchedUser.role === 'member' ? 'member' : 'owner',
            sessionVersion: matchedUser.session_version ?? 1,
          }
        : undefined
    );

    return jsonResponse(
      {
        ok: true,
        memberId: matchedUser?.member_id ?? stored.member_id,
        memberName: matchedUser?.name ?? stored.member_name,
        email: matchedUser?.email ?? null,
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    console.error('[passkey/login-verify] error:', err);
    return jsonResponse({ error: 'Gagal memverifikasi passkey.' }, 400);
  }
};
