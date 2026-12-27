import {
  DEFAULT_FAMILY_ID,
  bytesToBase64Url,
  createSessionCookie,
  createUniqueFamily,
  ensureAuthTables,
  getOrCreateAuthConfig,
  getOrCreateFamily,
  hashPassword,
  jsonResponse,
  makeEntityId,
  normalizeEmail,
  normalizeInviteCode,
  type FamilyRow,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const expectedClientId = context.env?.GOOGLE_CLIENT_ID?.trim();
  if (!expectedClientId) {
    return jsonResponse(
      {
        error:
          'Login Google belum diaktifkan di server (GOOGLE_CLIENT_ID belum dikonfigurasi). Silakan daftar atau masuk dengan email.',
      },
      503
    );
  }

  try {
    await ensureAuthTables(db);
    const body = (await context.request.json()) as {
      credential?: string;
      inviteCode?: string;
    };

    const credential = typeof body?.credential === 'string' ? body.credential.trim() : '';
    if (!credential) {
      return jsonResponse({ error: 'Token login Google tidak ditemukan.' }, 400);
    }

    const tokenRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!tokenRes.ok) {
      return jsonResponse({ error: 'Token Google tidak valid atau sudah kedaluwarsa.' }, 401);
    }

    const info = (await tokenRes.json()) as GoogleTokenInfo;
    if (info.aud !== expectedClientId) {
      return jsonResponse({ error: 'Token Google bukan untuk aplikasi ini.' }, 401);
    }

    const emailVerified = info.email_verified === true || info.email_verified === 'true';
    if (!emailVerified || !info.email || !info.sub) {
      return jsonResponse({ error: 'Akun Google harus memiliki email yang terverifikasi.' }, 401);
    }

    const email = normalizeEmail(info.email);
    const googleSub = info.sub;
    const displayName = (info.name && info.name.trim()) || email.split('@')[0];
    const pictureUrl = typeof info.picture === 'string' && info.picture.startsWith('https://') ? info.picture : null;

    let user = await db
      .prepare('SELECT * FROM users WHERE email = ? OR google_sub = ? LIMIT 1')
      .bind(email, googleSub)
      .first<UserRow>();

    const now = new Date().toISOString();

    if (user) {
      const nextAvatar = user.avatar_url || pictureUrl;
      await db
        .prepare('UPDATE users SET google_sub = ?, avatar_url = ?, updated_at = ? WHERE id = ?')
        .bind(googleSub, nextAvatar, now, user.id)
        .run();

      const config = await getOrCreateAuthConfig(db);
      const role = user.role === 'member' ? 'member' : 'owner';
      const cookie = await createSessionCookie(
        context.request,
        config.session_secret,
        user.member_id,
        user.name,
        {
          userId: user.id,
          email: user.email,
          familyId: user.family_id,
          role,
        }
      );

      return jsonResponse(
        {
          ok: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            memberId: user.member_id,
            role,
            avatarUrl: nextAvatar,
            hasPin: Boolean(user.pin_hash && user.pin_salt),
          },
        },
        200,
        { 'Set-Cookie': cookie }
      );
    }

    // Create brand-new user from verified Google identity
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

      const defaultFamilyName = `Keluarga ${displayName}`;
      if ((userCount?.total ?? 0) === 0 && hasLegacyLedger) {
        family = await getOrCreateFamily(db, DEFAULT_FAMILY_ID, defaultFamilyName);
      } else {
        family = await createUniqueFamily(db, defaultFamilyName);
      }
    }

    const randomPw = new Uint8Array(32);
    crypto.getRandomValues(randomPw);
    const { hash, salt } = await hashPassword(bytesToBase64Url(randomPw));
    const userId = makeEntityId('usr');
    const memberId = makeEntityId('mem');

    await db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, pin_hash, pin_salt, avatar_url, google_sub, family_id, member_id, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(userId, email, displayName, hash, salt, pictureUrl, googleSub, family.id, memberId, role, now, now)
      .run();

    const config = await getOrCreateAuthConfig(db);
    const cookie = await createSessionCookie(
      context.request,
      config.session_secret,
      memberId,
      displayName,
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
        user: {
          id: userId,
          email,
          name: displayName,
          memberId,
          role,
          avatarUrl: pictureUrl,
          hasPin: false,
        },
        family: { id: family.id, name: family.name, inviteCode: family.invite_code },
      },
      201,
      { 'Set-Cookie': cookie }
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal masuk dengan Google.' },
      500
    );
  }
};
