import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  ensureAuthTables,
  getOrCreateAuthConfig,
  isValidEmail,
  jsonResponse,
  normalizeEmail,
  recordFailedAttemptByKey,
  verifyPasswordHash,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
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
    if (!password) {
      return jsonResponse({ error: 'Masukkan kata sandi Anda.' }, 400);
    }

    const email = normalizeEmail(body.email);
    const ip = context.request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const rateKey = `email:${ip}:${email}`;

    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      const mins = Math.max(1, Math.ceil((limit.retryAfterSec ?? 60) / 60));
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
      await recordFailedAttemptByKey(rateKey, db);
      return jsonResponse({ error: 'Email atau kata sandi tidak cocok.' }, 401);
    }

    const valid = await verifyPasswordHash(password, user.password_hash, user.password_salt);
    if (!valid) {
      const remaining = await recordFailedAttemptByKey(rateKey, db);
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

    await clearFailedAttemptsByKey(rateKey, db);

    const config = await getOrCreateAuthConfig(db);
    const role = user.role === 'member' ? 'member' : 'owner';
    const cookie = await createSessionCookie(
      context.request,
      config.session_secret,
      user.member_id,
      user.name,
      {
        userId: user.id,
        email: user.email,
        familyId: user.family_id,
        role,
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
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal masuk dengan email.' },
      500
    );
  }
};
