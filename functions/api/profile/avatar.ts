import {
  enforceSameOriginMutation,
  ensureAuthTables,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../lib/auth';

const MAX_AVATAR_BYTES = 220_000;
const ALLOWED_PREFIX = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse({ error: 'Sesi akun email tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as { avatarUrl?: string | null };
    const raw = body?.avatarUrl;

    if (raw !== null && raw !== undefined) {
      if (typeof raw !== 'string' || raw.length > MAX_AVATAR_BYTES) {
        return jsonResponse(
          { error: 'Ukuran foto terlalu besar setelah kompresi. Gunakan foto yang lebih kecil.' },
          413
        );
      }
      if (!ALLOWED_PREFIX.test(raw)) {
        return jsonResponse(
          { error: 'Format foto tidak didukung. Gunakan gambar JPG, PNG, atau WebP.' },
          400
        );
      }
    }

    const finalAvatar = raw ?? null;
    await db
      .prepare('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?')
      .bind(finalAvatar, new Date().toISOString(), sessionRes.session.userId)
      .run();

    return jsonResponse({ ok: true, avatarUrl: finalAvatar });
  } catch (err) {
    console.error('[profile/avatar] error:', err);
    return jsonResponse({ error: 'Gagal menyimpan foto profil.' }, 500);
  }
};
