import {
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  getFamilyConnectedAccounts,
  jsonResponse,
  normalizeInviteCode,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  verifySession,
  type FamilyRow,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid || !sessionRes.session.userId) {
    return jsonResponse(
      { error: 'Silakan masuk dengan akun email terlebih dahulu untuk menyambungkan pembukuan.' },
      401
    );
  }

  try {
    await ensureAuthTables(db);
    const ip = getClientIp(context.request);
    const ipRateKey = `invite:ip:${ip}`;
    const userRateKey = `invite:user:${sessionRes.session.userId}`;

    const [ipLimit, userLimit] = await Promise.all([
      checkRateLimitByKey(ipRateKey, db),
      checkRateLimitByKey(userRateKey, db),
    ]);

    if (!ipLimit.allowed || !userLimit.allowed) {
      const waitSec = Math.max(ipLimit.retryAfterSec ?? 0, userLimit.retryAfterSec ?? 60);
      const mins = Math.max(1, Math.ceil(waitSec / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan kode sambung. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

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
      await Promise.all([
        recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 5 }),
        recordFailedAttemptByKey(userRateKey, db, { maxAttempts: 5 }),
      ]);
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

    await Promise.all([
      clearFailedAttemptsByKey(ipRateKey, db),
      clearFailedAttemptsByKey(userRateKey, db),
    ]);

    const now = new Date().toISOString();
    const oldFamilyId = currentUser.family_id;

    // If currentUser was owner of their previous family and leaves other members behind, promote oldest remaining member
    if (currentUser.role === 'owner') {
      const successor = await db
        .prepare('SELECT id FROM users WHERE family_id = ? AND id != ? ORDER BY created_at ASC LIMIT 1')
        .bind(oldFamilyId, currentUser.id)
        .first<{ id: string }>();
      if (successor) {
        await db
          .prepare("UPDATE users SET role = 'owner', updated_at = ? WHERE id = ?")
          .bind(now, successor.id)
          .run();
      }
    }

    const nextSv = (currentUser.session_version ?? 1) + 1;
    await db
      .prepare('UPDATE users SET family_id = ?, role = ?, session_version = ?, updated_at = ? WHERE id = ?')
      .bind(targetFamily.id, 'member', nextSv, now, currentUser.id)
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
        familyId: targetFamily.id,
        role: 'member',
        sessionVersion: nextSv,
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
    console.error('[family/connect] error:', err);
    return jsonResponse({ error: 'Gagal menyambungkan akun ke keluarga.' }, 500);
  }
};
