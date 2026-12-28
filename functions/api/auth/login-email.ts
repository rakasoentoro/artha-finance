import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  isValidEmail,
  jsonResponse,
  normalizeEmail,
  performDummyVerify,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  verifyPasswordHash,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      email?: string;
      password?: string;
    };

    if (!isValidEmail(body?.email)) {
      return jsonResponse({ error: 'Masukkan alamat email yang valid.' }, 400);
    }

    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || password.length > 128) {
      return jsonResponse({ error: 'Masukkan kata sandi Anda.' }, 400);
    }

    const email = normalizeEmail(body.email);
    const ip = getClientIp(context.request);
    const ipRateKey = `email:ip:${ip}`;
    const acctRateKey = `email:acct:${email}`;

    const [ipLimit, acctLimit] = await Promise.all([
      checkRateLimitByKey(ipRateKey, db),
      checkRateLimitByKey(acctRateKey, db),
    ]);

    if (!ipLimit.allowed || !acctLimit.allowed) {
      const waitSec = Math.max(ipLimit.retryAfterSec ?? 0, acctLimit.retryAfterSec ?? 60);
      const mins = Math.max(1, Math.ceil(waitSec / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan login salah. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const user = await db
      .prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first<UserRow>();

    if (!user) {
      await performDummyVerify(password, context.env?.AUTH_PEPPER);
      await Promise.all([
        recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 12 }),
        recordFailedAttemptByKey(acctRateKey, db, { maxAttempts: 6 }),
      ]);
      return jsonResponse({ error: 'Email atau kata sandi tidak cocok.' }, 401);
    }

    const valid = await verifyPasswordHash(
      password,
      user.password_hash,
      user.password_salt,
      context.env?.AUTH_PEPPER
    );

    if (!valid) {
      const [, remaining] = await Promise.all([
        recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 12 }),
        recordFailedAttemptByKey(acctRateKey, db, { maxAttempts: 6 }),
      ]);
      return jsonResponse(
        {
          error:
            remaining > 0
              ? `Email atau kata sandi tidak cocok. Sisa ${remaining} percobaan sebelum jeda keamanan.`
              : 'Terlalu banyak percobaan salah. Akun dijeda sementara selama 15 menit.',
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
        },
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    console.error('[auth/login-email] error:', err);
    return jsonResponse({ error: 'Gagal masuk dengan email. Coba beberapa saat lagi.' }, 500);
  }
};
