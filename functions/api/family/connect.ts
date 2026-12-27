import {
  createSessionCookie,
  ensureAuthTables,
  getFamilyConnectedAccounts,
  getOrCreateAuthConfig,
  jsonResponse,
  normalizeInviteCode,
  verifySession,
  type FamilyRow,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse(
      { error: 'Silakan masuk dengan akun email terlebih dahulu untuk menyambungkan pembukuan.' },
      401
    );
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as { inviteCode?: string };
    const code = typeof body?.inviteCode === 'string' ? normalizeInviteCode(body.inviteCode) : '';

    if (!code || code.length < 6) {
      return jsonResponse({ error: 'Masukkan kode sambung keluarga yang valid (contoh: ARTH-7K9P2M).' }, 400);
    }

    const targetFamily = await db
      .prepare('SELECT id, name, invite_code, created_at, updated_at FROM families WHERE invite_code = ?')
      .bind(code)
      .first<FamilyRow>();

    if (!targetFamily) {
      return jsonResponse(
        { error: 'Kode sambung tidak ditemukan. Pastikan kode dari pasangan Anda masih aktif.' },
        404
      );
    }

    const currentUser = await db
      .prepare('SELECT * FROM users WHERE id = ?')
      .bind(sessionRes.session.userId)
      .first<UserRow>();

    if (!currentUser) {
      return jsonResponse({ error: 'Akun pengguna tidak ditemukan.' }, 404);
    }

    if (currentUser.family_id === targetFamily.id) {
      return jsonResponse({ error: 'Akun Anda sudah tersambung dengan pembukuan keluarga ini.' }, 400);
    }

    const now = new Date().toISOString();
    await db
      .prepare('UPDATE users SET family_id = ?, role = ?, updated_at = ? WHERE id = ?')
      .bind(targetFamily.id, 'member', now, currentUser.id)
      .run();

    const config = await getOrCreateAuthConfig(db);
    const cookie = await createSessionCookie(
      context.request,
      config.session_secret,
      currentUser.member_id,
      currentUser.name,
      {
        userId: currentUser.id,
        email: currentUser.email,
        familyId: targetFamily.id,
        role: 'member',
      }
    );

    const connectedAccounts = await getFamilyConnectedAccounts(db, targetFamily.id);

    return jsonResponse(
      {
        ok: true,
        family: {
          id: targetFamily.id,
          name: targetFamily.name,
          inviteCode: targetFamily.invite_code,
          connectedAccounts,
        },
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal menyambungkan akun ke keluarga.' },
      500
    );
  }
};
