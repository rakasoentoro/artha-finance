import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, AuthenticatorTransport } from '@simplewebauthn/server';
import {
  base64UrlToBytes,
  createSessionCookie,
  ensureAuthTables,
  getOrCreateAuthConfig,
  getRpConfig,
  jsonResponse,
  type PagesContext,
  type PasskeyRow,
} from '../../../lib/auth';

interface ChallengeRow {
  challenge: string;
  expected_uv: string;
  expires_at: number;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      credential?: AuthenticationResponseJSON;
      challenge?: string;
    };

    if (!body?.credential?.id || !body?.challenge) {
      return jsonResponse({ error: 'Data verifikasi passkey tidak lengkap.' }, 400);
    }

    const challengeRow = await db
      .prepare("SELECT challenge, expected_uv, expires_at FROM auth_challenges WHERE challenge = ? AND type = 'login'")
      .bind(body.challenge)
      .first<ChallengeRow>();

    if (!challengeRow || challengeRow.expires_at < Date.now()) {
      return jsonResponse({ error: 'Sesi login passkey kedaluwarsa. Coba lagi.' }, 400);
    }

    await db.prepare('DELETE FROM auth_challenges WHERE challenge = ?').bind(body.challenge).run();

    const stored = await db
      .prepare('SELECT * FROM passkey_credentials WHERE id = ?')
      .bind(body.credential.id)
      .first<PasskeyRow>();

    // Explicit HTTP 404 when credential is not found so client can invoke Signal API
    if (!stored) {
      return jsonResponse({ error: 'Passkey tidak ditemukan atau sudah dicabut.' }, 404);
    }

    let transports: AuthenticatorTransport[] | undefined;
    try {
      const parsed = JSON.parse(stored.transports) as AuthenticatorTransport[];
      if (Array.isArray(parsed) && parsed.length > 0) transports = parsed;
    } catch {
      // Ignore malformed transports
    }

    const { rpID, expectedOrigin } = getRpConfig(context.request);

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
      return jsonResponse({ error: 'Verifikasi Sidik Jari / Face ID gagal.' }, 401);
    }

    await db
      .prepare('UPDATE passkey_credentials SET counter = ?, last_used_at = ? WHERE id = ?')
      .bind(verification.authenticationInfo.newCounter, Date.now(), stored.id)
      .run();

    const config = await getOrCreateAuthConfig(db);
    const matchedUser = await db
      .prepare('SELECT id, email, name, family_id, member_id, role FROM users WHERE member_id = ?')
      .bind(stored.member_id)
      .first<{
        id: string;
        email: string;
        name: string;
        family_id: string;
        member_id: string;
        role: string;
      }>();

    const cookie = await createSessionCookie(
      context.request,
      config.session_secret,
      matchedUser?.member_id ?? stored.member_id,
      matchedUser?.name ?? stored.member_name,
      matchedUser
        ? {
            userId: matchedUser.id,
            email: matchedUser.email,
            familyId: matchedUser.family_id,
            role: matchedUser.role === 'member' ? 'member' : 'owner',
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
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memverifikasi passkey.' },
      400
    );
  }
};
