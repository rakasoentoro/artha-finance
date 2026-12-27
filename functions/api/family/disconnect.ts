import {
  createSessionCookie,
  createUniqueFamily,
  ensureAuthTables,
  getOrCreateAuthConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse({ error: 'Hanya akun email yang dapat memisahkan diri dari pembukuan bersama.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const currentUser = await db
      .prepare('SELECT * FROM users WHERE id = ?')
      .bind(sessionRes.session.userId)
      .first<UserRow>();

    if (!currentUser) {
      return jsonResponse({ error: 'Akun pengguna tidak ditemukan.' }, 404);
    }

    const newFamily = await createUniqueFamily(db, `Buku ${currentUser.name}`);
    const now = new Date().toISOString();

    await db
      .prepare('UPDATE users SET family_id = ?, role = ?, updated_at = ? WHERE id = ?')
      .bind(newFamily.id, 'owner', now, currentUser.id)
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
        familyId: newFamily.id,
        role: 'owner',
      }
    );

    return jsonResponse(
      {
        ok: true,
        family: {
          id: newFamily.id,
          name: newFamily.name,
          inviteCode: newFamily.invite_code,
        },
      },
      200,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memisahkan akun dari pembukuan bersama.' },
      500
    );
  }
};
