import {
  DEFAULT_FAMILY_ID,
  createSessionCookie,
  createUniqueFamily,
  ensureAuthTables,
  getOrCreateAuthConfig,
  getOrCreateFamily,
  hashPassword,
  isValidEmail,
  jsonResponse,
  makeEntityId,
  normalizeEmail,
  normalizeInviteCode,
  validateStrongPassword,
  type FamilyRow,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      inviteCode?: string;
      familyName?: string;
    };

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 80) {
      return jsonResponse({ error: 'Nama lengkap minimal 2 karakter.' }, 400);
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
      return jsonResponse({ error: 'Email ini sudah terdaftar. Silakan masuk menggunakan email tersebut.' }, 409);
    }

    const rawInvite = typeof body?.inviteCode === 'string' ? normalizeInviteCode(body.inviteCode) : '';
    let family: FamilyRow;
    let role: 'owner' | 'member' = 'owner';

    if (rawInvite) {
      const targetFamily = await db
        .prepare('SELECT id, name, invite_code, created_at, updated_at FROM families WHERE invite_code = ?')
        .bind(rawInvite)
        .first<FamilyRow>();

      if (!targetFamily) {
        return jsonResponse(
          { error: 'Kode sambung keluarga tidak ditemukan. Periksa kembali kode dari pasangan Anda.' },
          404
        );
      }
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

    const { hash, salt } = await hashPassword(password);
    const now = new Date().toISOString();
    const userId = makeEntityId('usr');
    const memberId = makeEntityId('mem');

    await db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, pin_hash, pin_salt, avatar_url, google_sub, family_id, member_id, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?)`
      )
      .bind(userId, email, name, hash, salt, family.id, memberId, role, now, now)
      .run();

    const config = await getOrCreateAuthConfig(db);
    const cookie = await createSessionCookie(
      context.request,
      config.session_secret,
      memberId,
      name,
      {
        userId,
        email,
        familyId: family.id,
        role,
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
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal membuat akun baru.' },
      500
    );
  }
};
