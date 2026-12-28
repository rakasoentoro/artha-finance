import {
  DEFAULT_FAMILY_ID,
  enforceSameOriginMutation,
  ensureAuthTables,
  generateInviteCode,
  getOrCreateFamily,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  // Enforce RBAC: only family owner can rotate the family invite code
  if (sessionRes.session.userId && sessionRes.session.role !== 'owner') {
    return jsonResponse(
      { error: 'Hanya Pemilik Buku yang dapat memperbarui kode sambung keluarga.' },
      403
    );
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
    console.error('[family/regenerate-code] error:', err);
    return jsonResponse({ error: 'Gagal memperbarui kode sambung.' }, 500);
  }
};
