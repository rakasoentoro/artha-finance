import {
  enforceSameOriginMutation,
  ensureAuthTables,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.memberId) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as { id?: string };
    if (!body?.id || typeof body.id !== 'string') {
      return jsonResponse({ error: 'ID passkey tidak valid.' }, 400);
    }

    const targetKey = await db
      .prepare('SELECT id, member_id FROM passkey_credentials WHERE id = ?')
      .bind(body.id)
      .first<{ id: string; member_id: string }>();

    if (!targetKey) {
      return jsonResponse({ error: 'Passkey tidak ditemukan.' }, 404);
    }

    let authorized = targetKey.member_id === sessionRes.session.memberId;

    // Family owner may also revoke passkeys belonging to members within the exact same family
    if (!authorized && sessionRes.session.role === 'owner' && sessionRes.session.familyId) {
      const sameFamilyMember = await db
        .prepare('SELECT id FROM users WHERE family_id = ? AND member_id = ? LIMIT 1')
        .bind(sessionRes.session.familyId, targetKey.member_id)
        .first<{ id: string }>();
      authorized = Boolean(sameFamilyMember);
    }

    if (!authorized) {
      return jsonResponse({ error: 'Anda tidak memiliki izin menghapus passkey perangkat ini.' }, 403);
    }

    await db
      .prepare('DELETE FROM passkey_credentials WHERE id = ? AND member_id = ?')
      .bind(targetKey.id, targetKey.member_id)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[passkey/delete] error:', err);
    return jsonResponse({ error: 'Gagal menghapus passkey.' }, 500);
  }
};
