import {
  getOrCreateAuthConfig,
  hashPin,
  isValidSixDigitPin,
  jsonResponse,
  verifyPinHash,
  verifySession,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    const config = await getOrCreateAuthConfig(db);
    if (!config.pin_hash || !config.pin_salt) {
      return jsonResponse({ error: 'PIN belum diatur.' }, 400);
    }

    const body = (await context.request.json()) as {
      currentPin?: string;
      newPin?: string;
    };

    if (!isValidSixDigitPin(body?.currentPin) || !isValidSixDigitPin(body?.newPin)) {
      return jsonResponse({ error: 'PIN lama dan PIN baru wajib berupa 6 digit angka.' }, 400);
    }

    const valid = await verifyPinHash(body.currentPin, config.pin_hash, config.pin_salt);
    if (!valid) {
      return jsonResponse({ error: 'PIN saat ini tidak sesuai.' }, 401);
    }

    const { hash, salt } = await hashPin(body.newPin);
    await db
      .prepare('UPDATE family_auth_config SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?')
      .bind(hash, salt, new Date().toISOString(), config.id)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal mengubah PIN.' },
      500
    );
  }
};
