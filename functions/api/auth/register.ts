import {
  DEFAULT_FAMILY_ID,
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  createUniqueFamily,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  getOrCreateFamily,
  hashPassword,
  isValidEmail,
  jsonResponse,
  makeEntityId,
  normalizeEmail,
  normalizeInviteCode,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  validateStrongPassword,
  type FamilyRow,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const ip = getClientIp(context.request);
    const regRateKey = `register:ip:${ip}`;
    const inviteRateKey = `invite:ip:${ip}`;

    const regLimit = await checkRateLimitByKey(regRateKey, db);
    if (!regLimit.allowed) {
      const mins = Math.max(1, Math.ceil((regLimit.retryAfterSec ?? 60) / 60));
      return jsonResponse(
        { error: `Terlalu banyak pendaftaran akun dari jaringan ini. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const body = (await context.request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      inviteCode?: string;
      familyName?: string;
    };

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 80) {
      return jsonResponse({ error: 'Nama lengkap minimal 2 hingga 80 karakter.' }, 400);
    }

    if (!isValidEmail(body?.email)) {
      return jsonResponse({ error: 'Format email tidak valid.' }, 400);
    }
    const email = normalizeEmail(body.email);

    const passwordCheck = validateStrongPassword(body?.password);
    if (!passwordCheck.valid) {
      return jsonResponse({ error: passwordCheck.error ?? 'Kata sandi belum memenuhi syarat keamanan.' }, 400);
    }
    const password = body.password as string;

    const existingUser = await db
      .prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();

    if (existingUser) {
      await recordFailedAttemptByKey(regRateKey, db, { maxAttempts: 8 });
      return jsonResponse({ error: 'Email ini sudah terdaftar. Silakan masuk menggunakan email tersebut.' }, 409);
    }

    const rawInvite = typeof body?.inviteCode === 'string' ? normalizeInviteCode(body.inviteCode) : '';
    let family: FamilyRow;
    let role: 'owner' | 'member' = 'owner';

    if (rawInvite) {
      const inviteLimit = await checkRateLimitByKey(inviteRateKey, db);
      if (!inviteLimit.allowed) {
        return jsonResponse(
          { error: 'Terlalu banyak percobaan kode sambung tidak valid. Coba lagi dalam 15 menit.' },
          429
        );
      }

      const targetFamily = await db
        .prepare('SELECT id, name, invite_code, created_at, updated_at FROM families WHERE invite_code = ?')
        .bind(rawInvite)
        .first<FamilyRow>();

      if (!targetFamily) {
        await recordFailedAttemptByKey(inviteRateKey, db, { maxAttempts: 5 });
        return jsonResponse(
          { error: 'Kode sambung keluarga tidak ditemukan. Periksa kembali kode dari pasangan Anda.' },
          404
        );
      }
      await clearFailedAttemptsByKey(inviteRateKey, db);
      family = targetFamily;
      role = 'member';
    } else {
      const userCount = await db
        .prepare('SELECT COUNT(*) as total FROM users')
        .bind()
        .first<{ total: number }>();

      let hasLegacyLedger = false;
      try {
        const legacyRow = await db
          .prepare('SELECT id FROM family_ledger WHERE id = ?')
          .bind(DEFAULT_FAMILY_ID)
          .first<{ id: string }>();
        hasLegacyLedger = Boolean(legacyRow);
      } catch {
        hasLegacyLedger = false;
      }

      const defaultFamilyName =
        typeof body?.familyName === 'string' && body.familyName.trim()
          ? body.familyName.trim().slice(0, 80)
          : `Keluarga ${name}`;

      if ((userCount?.total ?? 0) === 0 && hasLegacyLedger) {
        family = await getOrCreateFamily(db, DEFAULT_FAMILY_ID, defaultFamilyName);
      } else {
        family = await createUniqueFamily(db, defaultFamilyName);
      }
    }

    await recordFailedAttemptByKey(regRateKey, db, { maxAttempts: 8 });

    const { hash, salt } = await hashPassword(password, undefined, context.env?.AUTH_PEPPER);
    const now = new Date().toISOString();
    const userId = makeEntityId('usr');
    const memberId = makeEntityId('mem');

    await db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, pin_hash, pin_salt, avatar_url, google_sub, family_id, member_id, role, session_version, email_verified, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, 1, 0, ?, ?)`
      )
      .bind(userId, email, name, hash, salt, family.id, memberId, role, now, now)
      .run();

    const secret = await resolveSessionSecret(db, context.env);
    const cookie = await createSessionCookie(
      context.request,
      secret,
      memberId,
      name,
      {
        userId,
        email,
        familyId: family.id,
        role,
        sessionVersion: 1,
      }
    );

    return jsonResponse(
      {
        ok: true,
        user: { id: userId, email, name, memberId, role, avatarUrl: null, hasPin: false },
        family: { id: family.id, name: family.name, inviteCode: family.invite_code },
      },
      201,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    console.error('[auth/register] error:', err);
    return jsonResponse({ error: 'Gagal membuat akun baru. Coba beberapa saat lagi.' }, 500);
  }
};
