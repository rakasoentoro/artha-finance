import { generateAuthenticationOptions } from '@simplewebauthn/server';
import {
  checkRateLimitByKey,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  getRpConfig,
  jsonResponse,
  recordFailedAttemptByKey,
  type PagesContext,
} from '../../../lib/auth';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const ip = getClientIp(context.request);
    const rateKey = `pk-opt:ip:${ip}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      return jsonResponse({ error: 'Terlalu banyak permintaan passkey. Coba lagi sebentar.' }, 429);
    }
    await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 30, lockoutMs: 5 * 60 * 1000 });

    const { rpID } = getRpConfig(context.request, context.env);

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [], // Discoverable passkey login (1 tap, no username required)
      userVerification: 'preferred',
    });

    const now = Date.now();
    await db.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run();
    await db
      .prepare(
        `INSERT INTO auth_challenges (challenge, type, member_id, member_name, session_user_id, expected_uv, expires_at)
         VALUES (?, 'login', NULL, NULL, NULL, 'preferred', ?)`
      )
      .bind(options.challenge, now + CHALLENGE_TTL_MS)
      .run();

    return jsonResponse(options);
  } catch (err) {
    console.error('[passkey/login-options] error:', err);
    return jsonResponse({ error: 'Gagal membuat tantangan passkey.' }, 500);
  }
};
