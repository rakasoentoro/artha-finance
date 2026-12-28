import {
  createSessionCookie,
  createUniqueFamily,
  enforceSameOriginMutation,
  ensureAuthTables,
  jsonResponse,
  resolveSessionSecret,
  verifySession,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse(
      { error: 'Hanya akun email yang dapat memisahkan diri dari pembukuan bersama.' },
      401
    );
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

    const otherMembersRes = await db
      .prepare('SELECT id, role FROM users WHERE family_id = ? AND id != ? ORDER BY created_at ASC')
      .bind(currentUser.family_id, currentUser.id)
      .all<{ id: string; role: string }>();

    const otherMembers = otherMembersRes.results ?? [];
    if (otherMembers.length === 0) {
      return jsonResponse(
        { error: 'Pembukuan ini hanya memiliki akun Anda; tidak ada pasangan yang terhubung untuk dipisahkan.' },
        400
      );
    }

    const now = new Date().toISOString();

    // Ensure the remaining shared family always retains at least one owner
    const hasRemainingOwner = otherMembers.some((m) => m.role === 'owner');
    if (!hasRemainingOwner) {
      await db
        .prepare("UPDATE users SET role = 'owner', updated_at = ? WHERE id = ?")
        .bind(now, otherMembers[0].id)
        .run();
    }

    const newFamily = await createUniqueFamily(db, `Buku ${currentUser.name}`);
    const nextSv = (currentUser.session_version ?? 1) + 1;

    await db
      .prepare('UPDATE users SET family_id = ?, role = ?, session_version = ?, updated_at = ? WHERE id = ?')
      .bind(newFamily.id, 'owner', nextSv, now, currentUser.id)
      .run();

    const secret = await resolveSessionSecret(db, context.env);
    const cookie = await createSessionCookie(
      context.request,
      secret,
      currentUser.member_id,
      currentUser.name,
      {
        userId: currentUser.id,
        email: currentUser.email,
        familyId: newFamily.id,
        role: 'owner',
        sessionVersion: nextSv,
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
    console.error('[family/disconnect] error:', err);
    return jsonResponse({ error: 'Gagal memisahkan akun dari pembukuan bersama.' }, 500);
  }
};
