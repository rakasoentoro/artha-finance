import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  isValidEmail,
  isValidSixDigitPin,
  jsonResponse,
  normalizeEmail,
  performDummyVerify,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  verifyPinHash,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

const GENERIC_PIN_AUTH_ERROR =
  'Email atau PIN login tidak sesuai, atau PIN pribadi belum diaktifkan pada akun tersebut.';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      email?: string;
      pin?: string;
    };

    if (!isValidEmail(body?.email)) {
      return jsonResponse({ error: 'Masukkan email akun Anda untuk login menggunakan PIN.' }, 400);
    }

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN login wajib berupa 6 digit angka.' }, 400);
    }

    const email = normalizeEmail(body.email);
    const ip = getClientIp(context.request);
    const ipRateKey = `pin:ip:${ip}`;
    const acctRateKey = `pin:acct:${email}`;

    const [ipLimit, acctLimit] = await Promise.all([
      checkRateLimitByKey(ipRateKey, db),
      checkRateLimitByKey(acctRateKey, db),
    ]);

    if (!ipLimit.allowed || !acctLimit.allowed) {
      const waitSec = Math.max(ipLimit.retryAfterSec ?? 0, acctLimit.retryAfterSec ?? 60);
      const mins = Math.max(1, Math.ceil(waitSec / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const user = await db
      .prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first<UserRow>();

    if (!user || !user.pin_hash || !user.pin_salt) {
      await performDummyVerify(body.pin, context.env?.AUTH_PEPPER);
      await Promise.all([
        recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 10, lockoutMs: 30 * 60 * 1000 }),
        recordFailedAttemptByKey(acctRateKey, db, { maxAttempts: 5, lockoutMs: 30 * 60 * 1000 }),
      ]);
      return jsonResponse({ error: GENERIC_PIN_AUTH_ERROR }, 401);
    }

    const valid = await verifyPinHash(body.pin, user.pin_hash, user.pin_salt, context.env?.AUTH_PEPPER);
    if (!valid) {
      const [, remaining] = await Promise.all([
        recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 10, lockoutMs: 30 * 60 * 1000 }),
        recordFailedAttemptByKey(acctRateKey, db, { maxAttempts: 5, lockoutMs: 30 * 60 * 1000 }),
      ]);
      return jsonResponse(
        {
          error:
            remaining > 0
              ? GENERIC_PIN_AUTH_ERROR
              : 'Percobaan PIN melampaui batas aman. Akses PIN dijeda selama 30 menit.',
        },
        401
      );
    }

    await clearFailedAttemptsByKey(acctRateKey, db);

    const secret = await resolveSessionSecret(db, context.env);
    const role = user.role === 'member' ? 'member' : 'owner';
    const cookie = await createSessionCookie(
      context.request,
      secret,
      user.member_id,
      user.name,
      {
        userId: user.id,
        email: user.email,
        familyId: user.family_id,
        role,
        sessionVersion: user.session_version ?? 1,
      }
    );

    return jsonResponse(
      {
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          memberId: user.member_id,
          role,
          avatarUrl: user.avatar_url ?? null,
          hasPin: true,
        },
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    console.error('[auth/login-pin] error:', err);
    return jsonResponse({ error: 'Gagal memverifikasi PIN login.' }, 500);
  }
};
