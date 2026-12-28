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
    return jsonResponse(
      { error: 'Masuk menggunakan akun email Anda terlebih dahulu untuk mengatur PIN pribadi.' },
      401
    );
  }

  try {
    await ensureAuthTables(db);
    const rateKey = `pin-change:${sessionRes.session.userId}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      return jsonResponse(
        { error: 'Terlalu banyak percobaan PIN salah. Coba lagi dalam 15 menit.' },
        429
      );
    }

    const body = (await context.request.json()) as {
      pin?: string;
      currentPin?: string;
      disable?: boolean;
    };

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

    const hasExistingPin = Boolean(user.pin_hash && user.pin_salt);

    // Strictly require currentPin whenever an existing PIN is modified or disabled
    if (hasExistingPin) {
      if (!isValidSixDigitPin(body?.currentPin)) {
        return jsonResponse({ error: 'Masukkan PIN pribadi saat ini (6 digit) untuk konfirmasi.' }, 401);
      }
      const validCurrent = await verifyPinHash(
        body.currentPin,
        user.pin_hash!,
        user.pin_salt!,
        context.env?.AUTH_PEPPER
      );
      if (!validCurrent) {
        await recordFailedAttemptByKey(rateKey, db, { maxAttempts: 5 });
        return jsonResponse({ error: 'PIN saat ini tidak sesuai.' }, 401);
      }
      await clearFailedAttemptsByKey(rateKey, db);
    }

    const nowIso = new Date().toISOString();
    const nextSv = (user.session_version ?? 1) + (hasExistingPin ? 1 : 0);

    if (body?.disable) {
      return jsonResponse(
        { error: 'PIN 6 digit bersifat wajib untuk keamanan akun dan tidak dapat dinonaktifkan.' },
        403
      );
    }

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN wajib berupa tepat 6 digit angka.' }, 400);
    }

    if (isWeakSixDigitPin(body.pin)) {
      return jsonResponse(
        { error: 'PIN terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).' },
        400
      );
    }

    const { hash, salt } = await hashPin(body.pin, undefined, context.env?.AUTH_PEPPER);
    await db
      .prepare(
        'UPDATE users SET pin_hash = ?, pin_salt = ?, session_version = ?, updated_at = ? WHERE id = ?'
      )
      .bind(hash, salt, nextSv, nowIso, user.id)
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
    console.error('[auth/setup-pin] error:', err);
    return jsonResponse({ error: 'Gagal menyimpan PIN login pribadi.' }, 500);
  }
};

export const onRequestDelete = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  return jsonResponse(
    { error: 'PIN 6 digit bersifat wajib untuk keamanan akun dan tidak dapat dihapus.' },
    405
  );
};
