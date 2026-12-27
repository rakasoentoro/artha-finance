import {
  ensureAuthTables,
  hashPin,
  isValidSixDigitPin,
  jsonResponse,
  verifyPinHash,
  verifySession,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const user = await db
      .prepare('SELECT id, pin_hash, pin_salt FROM users WHERE id = ?')
      .bind(sessionRes.session.userId)
      .first<Pick<UserRow, 'id' | 'pin_hash' | 'pin_salt'>>();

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

    const valid = await verifyPinHash(body.currentPin, user.pin_hash, user.pin_salt);
    if (!valid) {
      return jsonResponse({ error: 'PIN saat ini tidak sesuai.' }, 401);
    }

    const { hash, salt } = await hashPin(body.newPin);
    await db
      .prepare('UPDATE users SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?')
      .bind(hash, salt, new Date().toISOString(), user.id)
      .run();

    return jsonResponse({ ok: true, hasPin: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal mengubah PIN.' },
      500
    );
  }
};
