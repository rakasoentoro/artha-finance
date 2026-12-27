import {
  createSessionCookie,
  getOrCreateAuthConfig,
  hashPin,
  isValidSixDigitPin,
  jsonResponse,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    const config = await getOrCreateAuthConfig(db);
    if (config.pin_hash && config.pin_salt) {
      return jsonResponse({ error: 'PIN Keluarga sudah dibuat. Silakan masuk menggunakan PIN.' }, 409);
    }

    const body = (await context.request.json()) as {
      pin?: string;
      memberId?: string;
      memberName?: string;
    };

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'PIN wajib berupa 6 digit angka.' }, 400);
    }

    const { hash, salt } = await hashPin(body.pin);
    const now = new Date().toISOString();

    await db
      .prepare('UPDATE family_auth_config SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?')
      .bind(hash, salt, now, config.id)
      .run();

    const memberId = typeof body.memberId === 'string' && body.memberId.trim() ? body.memberId.trim() : 'mem-raka';
    const memberName = typeof body.memberName === 'string' && body.memberName.trim() ? body.memberName.trim() : 'Raka';
    const cookie = await createSessionCookie(context.request, config.session_secret, memberId, memberName);

    return jsonResponse(
      { ok: true, memberId, memberName },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal membuat PIN keluarga.' },
      500
    );
  }
};
