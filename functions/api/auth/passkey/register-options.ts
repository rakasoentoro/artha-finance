import { generateRegistrationOptions } from '@simplewebauthn/server';
import type { AuthenticatorTransport } from '@simplewebauthn/server';
import {
  enforceSameOriginMutation,
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
  type PasskeyRow,
  type UserRow,
} from '../../../lib/auth';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.memberId) {
    return jsonResponse(
      { error: 'Silakan masuk terlebih dahulu sebelum mendaftarkan Sidik Jari / Face ID.' },
      401
    );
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

    const body = (await context.request.json().catch(() => ({}))) as {
      promotion?: boolean;
    };

    // Security fix (AF-02): strictly bind passkey registration to the authenticated session identity
    const memberId = sessionRes.session.memberId;
    const memberName = sessionRes.session.memberName || 'Anggota Keluarga';
    const sessionOwnerKey = sessionRes.session.userId ?? memberId;
    const isPromotion = Boolean(body.promotion);

    const existingRes = await db
      .prepare('SELECT id, transports FROM passkey_credentials WHERE member_id = ?')
      .bind(memberId)
      .all<Pick<PasskeyRow, 'id' | 'transports'>>();

    const excludeCredentials = (existingRes.results ?? []).map((row) => {
      let transports: AuthenticatorTransport[] | undefined;
      try {
        const parsed = JSON.parse(row.transports) as AuthenticatorTransport[];
        if (Array.isArray(parsed) && parsed.length > 0) transports = parsed;
      } catch {
        // Ignore malformed transports
      }
      return { id: row.id, transports };
    });

    const { rpID, rpName } = getRpConfig(context.request, context.env);
    const userID = new TextEncoder().encode(`artha:${memberId}`);

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID,
      userName: `${memberName} — Artha Keluarga`,
      userDisplayName: memberName,
      attestationType: 'none',
      excludeCredentials,
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'preferred',
        ...(isPromotion ? { authenticatorAttachment: 'platform' as const } : {}),
      },
    });

    const now = Date.now();
    await db.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run();
    await db
      .prepare(
        `INSERT INTO auth_challenges (challenge, type, member_id, member_name, session_user_id, expected_uv, expires_at)
         VALUES (?, 'register', ?, ?, ?, 'preferred', ?)`
      )
      .bind(options.challenge, memberId, memberName, sessionOwnerKey, now + CHALLENGE_TTL_MS)
      .run();

    return jsonResponse(options);
  } catch (err) {
    console.error('[passkey/register-options] error:', err);
    return jsonResponse({ error: 'Gagal menyiapkan pendaftaran passkey.' }, 500);
  }
};
