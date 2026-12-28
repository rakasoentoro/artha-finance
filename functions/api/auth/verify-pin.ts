import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  enforceSameOriginMutation,
  ensureAuthTables,
  isValidSixDigitPin,
  jsonResponse,
  recordFailedAttemptByKey,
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
    const rateKey = `pin-unlock:${sessionRes.session.userId}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      const waitMins = Math.max(1, Math.ceil((limit.retryAfterSec ?? 60) / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${waitMins} menit.` },
        429
      );
    }

    const body = (await context.request.json().catch(() => ({}))) as { pin?: string };
    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN wajib berupa 6 digit angka.' }, 400);
    }

    const user = await db
      .prepare('SELECT pin_hash, pin_salt FROM users WHERE id = ?')
      .bind(sessionRes.session.userId)
      .first<Pick<UserRow, 'pin_hash' | 'pin_salt'>>();

    if (!user || !user.pin_hash || !user.pin_salt) {
      return jsonResponse({ error: 'PIN 6 digit belum diatur.' }, 400);
    }

    const valid = await verifyPinHash(body.pin, user.pin_hash, user.pin_salt, context.env?.AUTH_PEPPER);
    if (!valid) {
      const remaining = await recordFailedAttemptByKey(rateKey, db, {
        maxAttempts: 5,
        lockoutMs: 15 * 60 * 1000,
      });
      return jsonResponse(
        {
          error:
            remaining > 0
              ? `PIN tidak sesuai. Sisa percobaan: ${remaining}.`
              : 'Terlalu banyak percobaan PIN salah. Verifikasi dijeda selama 15 menit.',
        },
        401
      );
    }

    await clearFailedAttemptsByKey(rateKey, db);
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[auth/verify-pin] error:', err);
    return jsonResponse({ error: 'Gagal memverifikasi PIN.' }, 500);
  }
};
