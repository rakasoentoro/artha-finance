import { generateAuthenticationOptions } from '@simplewebauthn/server';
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
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.memberId) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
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
          { error: 'Buat PIN 6 digit terlebih dahulu sebelum menggunakan biometrik.' },
          400
        );
      }
    }

    const memberId = sessionRes.session.memberId;
    const memberName = sessionRes.session.memberName || 'Anggota Keluarga';
    const sessionOwnerKey = sessionRes.session.userId ?? memberId;

    const existingRes = await db
      .prepare('SELECT id, transports FROM passkey_credentials WHERE member_id = ?')
      .bind(memberId)
      .all<Pick<PasskeyRow, 'id' | 'transports'>>();

    const rows = existingRes.results ?? [];
    if (rows.length === 0) {
      return jsonResponse(
        { error: 'Belum ada kredensial biometrik terdaftar untuk akun ini.' },
        404
      );
    }

    const allowCredentials = rows.map((row) => {
      let transports: AuthenticatorTransport[] | undefined;
      try {
        const parsed = JSON.parse(row.transports) as AuthenticatorTransport[];
        if (Array.isArray(parsed) && parsed.length > 0) transports = parsed;
      } catch {
        // Ignore malformed transports
      }
      return { id: row.id, transports };
    });

    const { rpID } = getRpConfig(context.request, context.env);

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials,
      userVerification: 'preferred',
    });

    const now = Date.now();
    await db.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run();
    await db
      .prepare(
        `INSERT INTO auth_challenges (challenge, type, member_id, member_name, session_user_id, expected_uv, expires_at)
         VALUES (?, 'reauth', ?, ?, ?, 'preferred', ?)`
      )
      .bind(options.challenge, memberId, memberName, sessionOwnerKey, now + CHALLENGE_TTL_MS)
      .run();

    return jsonResponse(options);
  } catch (err) {
    console.error('[passkey/reauth-options] error:', err);
    return jsonResponse({ error: 'Gagal menyiapkan verifikasi biometrik.' }, 500);
  }
};
