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
    return jsonResponse(
      { error: 'Masuk menggunakan akun email Anda terlebih dahulu untuk mengatur PIN pribadi.' },
      401
    );
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      pin?: string;
      currentPin?: string;
      disable?: boolean;
    };

    const user = await db
      .prepare('SELECT id, pin_hash, pin_salt FROM users WHERE id = ?')
      .bind(sessionRes.session.userId)
      .first<Pick<UserRow, 'id' | 'pin_hash' | 'pin_salt'>>();

    if (!user) {
      return jsonResponse({ error: 'Akun pengguna tidak ditemukan.' }, 404);
    }

    if (body?.disable) {
      await db
        .prepare('UPDATE users SET pin_hash = NULL, pin_salt = NULL, updated_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), user.id)
        .run();
      return jsonResponse({ ok: true, hasPin: false });
    }

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN wajib berupa tepat 6 digit angka.' }, 400);
    }

    if (user.pin_hash && user.pin_salt && body?.currentPin) {
      if (!isValidSixDigitPin(body.currentPin)) {
        return jsonResponse({ error: 'PIN saat ini wajib 6 digit angka.' }, 400);
      }
      const validCurrent = await verifyPinHash(body.currentPin, user.pin_hash, user.pin_salt);
      if (!validCurrent) {
        return jsonResponse({ error: 'PIN saat ini tidak sesuai.' }, 401);
      }
    }

    const { hash, salt } = await hashPin(body.pin);
    await db
      .prepare('UPDATE users SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?')
      .bind(hash, salt, new Date().toISOString(), user.id)
      .run();

    return jsonResponse({ ok: true, hasPin: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan PIN login pribadi.' },
      500
    );
  }
};

export const onRequestDelete = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    await db
      .prepare('UPDATE users SET pin_hash = NULL, pin_salt = NULL, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), sessionRes.session.userId)
      .run();
    return jsonResponse({ ok: true, hasPin: false });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal menonaktifkan PIN pribadi.' },
      500
    );
  }
};
