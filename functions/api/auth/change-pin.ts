import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  enforceSameOriginMutation,
  ensureAuthTables,
  hashPin,
  isValidSixDigitPin,
  isWeakSixDigitPin,
  jsonResponse,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  verifyPinHash,
  verifySession,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const rateKey = `pin-change:${sessionRes.session.userId}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      return jsonResponse(
        { error: 'Terlalu banyak percobaan PIN lama salah. Coba lagi dalam 15 menit.' },
        429
      );
    }

    const user = await db
      .prepare(
        'SELECT id, email, name, family_id, member_id, role, pin_hash, pin_salt, session_version FROM users WHERE id = ?'
      )
      .bind(sessionRes.session.userId)
      .first<
        Pick<
          UserRow,
          'id' | 'email' | 'name' | 'family_id' | 'member_id' | 'role' | 'pin_hash' | 'pin_salt' | 'session_version'
        >
      >();

    if (!user) {
      return jsonResponse({ error: 'Akun pengguna tidak ditemukan.' }, 404);
    }

    if (!user.pin_hash || !user.pin_salt) {
      return jsonResponse({ error: 'PIN pribadi belum diaktifkan. Aktifkan terlebih dahulu.' }, 400);
    }

    const body = (await context.request.json()) as {
      currentPin?: string;
      newPin?: string;
    };

    if (!isValidSixDigitPin(body?.currentPin) || !isValidSixDigitPin(body?.newPin)) {
      return jsonResponse({ error: 'PIN lama dan PIN baru wajib berupa 6 digit angka.' }, 400);
    }

    if (isWeakSixDigitPin(body.newPin)) {
      return jsonResponse(
        { error: 'PIN baru terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).' },
        400
      );
    }

    const valid = await verifyPinHash(
      body.currentPin,
      user.pin_hash,
      user.pin_salt,
      context.env?.AUTH_PEPPER
    );
    if (!valid) {
      await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 5 });
      return jsonResponse({ error: 'PIN saat ini tidak sesuai.' }, 401);
    }

    await clearFailedAttemptsByKey(rateKey, db);

    const { hash, salt } = await hashPin(body.newPin, undefined, context.env?.AUTH_PEPPER);
    const nextSv = (user.session_version ?? 1) + 1;

    await db
      .prepare(
        'UPDATE users SET pin_hash = ?, pin_salt = ?, session_version = ?, updated_at = ? WHERE id = ?'
      )
      .bind(hash, salt, nextSv, new Date().toISOString(), user.id)
      .run();

    const secret = await resolveSessionSecret(db, context.env);
    const role = user.role === 'member' ? 'member' : 'owner';
    const cookie = await createSessionCookie(context.request, secret, user.member_id, user.name, {
      userId: user.id,
      email: user.email,
      familyId: user.family_id,
      role,
      sessionVersion: nextSv,
    });

    return jsonResponse({ ok: true, hasPin: true }, 200, { 'Set-Cookie': cookie });
  } catch (err) {
    console.error('[auth/change-pin] error:', err);
    return jsonResponse({ error: 'Gagal mengubah PIN.' }, 500);
  }
};
