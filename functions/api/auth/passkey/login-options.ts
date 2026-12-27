import { generateAuthenticationOptions } from '@simplewebauthn/server';
import {
  ensureAuthTables,
  getRpConfig,
  jsonResponse,
  type PagesContext,
} from '../../../lib/auth';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const { rpID } = getRpConfig(context.request);

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [], // Discoverable passkey login (1 tap, no username required)
      userVerification: 'preferred',
    });

    const now = Date.now();
    await db.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run();
    await db
      .prepare(
        `INSERT INTO auth_challenges (challenge, type, member_id, member_name, expected_uv, expires_at)
         VALUES (?, 'login', NULL, NULL, 'preferred', ?)`
      )
      .bind(options.challenge, now + CHALLENGE_TTL_MS)
      .run();

    return jsonResponse(options);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal membuat tantangan passkey.' },
      500
    );
  }
};
