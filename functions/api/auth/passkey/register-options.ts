import { generateRegistrationOptions } from '@simplewebauthn/server';
import type { AuthenticatorTransport } from '@simplewebauthn/server';
import {
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
  type PasskeyRow,
} from '../../../lib/auth';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Silakan masuk dengan PIN terlebih dahulu sebelum mendaftarkan Sidik Jari / Face ID.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json().catch(() => ({}))) as {
      memberId?: string;
      memberName?: string;
      promotion?: boolean;
    };

    const memberId = (body.memberId && body.memberId.trim()) || sessionRes.session.memberId || 'mem-raka';
    const memberName = (body.memberName && body.memberName.trim()) || sessionRes.session.memberName || 'Keluarga';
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

    const { rpID, rpName } = getRpConfig(context.request);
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

    // Clean expired challenges and persist this challenge
    const now = Date.now();
    await db.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run();
    await db
      .prepare(
        `INSERT INTO auth_challenges (challenge, type, member_id, member_name, expected_uv, expires_at)
         VALUES (?, 'register', ?, ?, 'preferred', ?)`
      )
      .bind(options.challenge, memberId, memberName, now + CHALLENGE_TTL_MS)
      .run();

    return jsonResponse(options);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan pendaftaran passkey.' },
      500
    );
  }
};
