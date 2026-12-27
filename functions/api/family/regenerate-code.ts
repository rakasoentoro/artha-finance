import {
  DEFAULT_FAMILY_ID,
  ensureAuthTables,
  generateInviteCode,
  getOrCreateFamily,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const familyId = sessionRes.session.familyId || DEFAULT_FAMILY_ID;
    await getOrCreateFamily(db, familyId);

    const now = new Date().toISOString();
    for (let attempt = 0; attempt < 6; attempt++) {
      const nextCode = generateInviteCode();
      try {
        await db
          .prepare('UPDATE families SET invite_code = ?, updated_at = ? WHERE id = ?')
          .bind(nextCode, now, familyId)
          .run();
        return jsonResponse({ ok: true, inviteCode: nextCode });
      } catch {
        // Retry on rare collision
      }
    }

    return jsonResponse({ error: 'Gagal membuat ulang kode sambung. Coba lagi.' }, 500);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memperbarui kode sambung.' },
      500
    );
  }
};
