import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  ensureAuthTables,
  getOrCreateAuthConfig,
  isValidEmail,
  isValidSixDigitPin,
  jsonResponse,
  normalizeEmail,
  recordFailedAttemptByKey,
  verifyPinHash,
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
      pin?: string;
    };

    if (!isValidEmail(body?.email)) {
      return jsonResponse({ error: 'Masukkan email akun Anda untuk login menggunakan PIN.' }, 400);
    }

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN login wajib berupa 6 digit angka.' }, 400);
    }

    const email = normalizeEmail(body.email);
    const ip = context.request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const rateKey = `pin:${ip}:${email}`;

    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      const mins = Math.max(1, Math.ceil((limit.retryAfterSec ?? 60) / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const user = await db
      .prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first<UserRow>();

    if (!user) {
      await recordFailedAttemptByKey(rateKey, db);
      return jsonResponse({ error: 'Akun email tidak ditemukan.' }, 404);
    }

    if (!user.pin_hash || !user.pin_salt) {
      return jsonResponse(
        {
          error:
            'PIN login belum diaktifkan untuk akun ini. Silakan masuk dengan email & kata sandi lalu aktifkan PIN di menu Pengaturan.',
        },
        400
      );
    }

    const valid = await verifyPinHash(body.pin, user.pin_hash, user.pin_salt);
    if (!valid) {
      const remaining = await recordFailedAttemptByKey(rateKey, db);
      return jsonResponse(
        {
          error:
            remaining > 0
              ? `PIN tidak cocok. Sisa ${remaining} percobaan sebelum jeda keamanan.`
              : 'PIN salah beberapa kali. Akses dijeda selama 15 menit demi keamanan.',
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
          avatarUrl: user.avatar_url ?? null,
          hasPin: true,
        },
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memverifikasi PIN login.' },
      500
    );
  }
};
