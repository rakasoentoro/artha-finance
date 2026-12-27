import {
  checkRateLimit,
  clearFailedAttempts,
  createSessionCookie,
  getOrCreateAuthConfig,
  isValidSixDigitPin,
  jsonResponse,
  recordFailedAttempt,
  verifyPinHash,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    const config = await getOrCreateAuthConfig(db);
    if (!config.pin_hash || !config.pin_salt) {
      return jsonResponse({ error: 'PIN belum diatur. Silakan buat PIN keluarga terlebih dahulu.' }, 400);
    }

    const limit = await checkRateLimit(context.request, db);
    if (!limit.allowed) {
      const mins = Math.max(1, Math.ceil((limit.retryAfterSec ?? 60) / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan salah. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const body = (await context.request.json()) as {
      pin?: string;
      memberId?: string;
      memberName?: string;
    };

    if (!isValidSixDigitPin(body?.pin)) {
      return jsonResponse({ error: 'Masukkan PIN 6 digit angka.' }, 400);
    }

    const valid = await verifyPinHash(body.pin, config.pin_hash, config.pin_salt);
    if (!valid) {
      const remaining = await recordFailedAttempt(context.request, db);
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

    await clearFailedAttempts(context.request, db);

    const memberId = typeof body.memberId === 'string' && body.memberId.trim() ? body.memberId.trim() : 'mem-raka';
    const memberName = typeof body.memberName === 'string' && body.memberName.trim() ? body.memberName.trim() : 'Keluarga';
    const cookie = await createSessionCookie(context.request, config.session_secret, memberId, memberName);

    return jsonResponse(
      { ok: true, memberId, memberName },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memverifikasi PIN.' },
      500
    );
  }
};
