import {
  DEFAULT_FAMILY_ID,
  DEFAULT_FIREBASE_PROJECT_ID,
  bytesToBase64Url,
  checkRateLimitByKey,
  clearFailedAttemptsByKey,
  createSessionCookie,
  createUniqueFamily,
  enforceSameOriginMutation,
  ensureAuthTables,
  getClientIp,
  getOrCreateFamily,
  hashPassword,
  jsonResponse,
  makeEntityId,
  normalizeEmail,
  normalizeInviteCode,
  recordFailedAttemptByKey,
  resolveSessionSecret,
  verifyFirebaseGoogleIdToken,
  verifyGoogleOAuthIdToken,
  verifyPasswordHash,
  type FamilyRow,
  type PagesContext,
  type UserRow,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const expectedClientId = context.env?.GOOGLE_CLIENT_ID?.trim();
  const firebaseProjectId =
    context.env?.FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_PROJECT_ID;
  const pepper = context.env?.AUTH_PEPPER;

  try {
    await ensureAuthTables(db);
    const ip = getClientIp(context.request);
    const ipRateKey = `google:ip:${ip}`;
    const inviteRateKey = `invite:ip:${ip}`;

    const ipLimit = await checkRateLimitByKey(ipRateKey, db);
    if (!ipLimit.allowed) {
      const mins = Math.max(1, Math.ceil((ipLimit.retryAfterSec ?? 60) / 60));
      return jsonResponse(
        { error: `Terlalu banyak percobaan autentikasi gagal. Coba lagi dalam ${mins} menit.` },
        429
      );
    }

    const body = (await context.request.json()) as {
      credential?: string;
      firebaseIdToken?: string;
      inviteCode?: string;
      linkPassword?: string;
      claimUnverifiedEmail?: boolean;
    };

    const firebaseIdToken = typeof body?.firebaseIdToken === 'string' ? body.firebaseIdToken.trim() : '';
    const credential = typeof body?.credential === 'string' ? body.credential.trim() : '';

    if (!firebaseIdToken && !credential) {
      return jsonResponse({ error: 'Token login Google tidak ditemukan.' }, 400);
    }

    let verifiedIdentity = null;

    if (firebaseIdToken) {
      verifiedIdentity = await verifyFirebaseGoogleIdToken(firebaseIdToken, firebaseProjectId);
      if (!verifiedIdentity) {
        await recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 10 });
        return jsonResponse({ error: 'Token Google Firebase tidak valid atau sudah kedaluwarsa.' }, 401);
      }
    } else {
      if (!expectedClientId) {
        return jsonResponse(
          { error: 'Login Google GIS belum dikonfigurasi. Gunakan tombol Sign in with Google.' },
          503
        );
      }
      verifiedIdentity = await verifyGoogleOAuthIdToken(credential, expectedClientId);
      if (!verifiedIdentity) {
        await recordFailedAttemptByKey(ipRateKey, db, { maxAttempts: 10 });
        return jsonResponse({ error: 'Token Google tidak valid atau bukan untuk aplikasi ini.' }, 401);
      }
    }

    const email = normalizeEmail(verifiedIdentity.email);
    const googleSub = verifiedIdentity.sub;
    const displayName = verifiedIdentity.name;
    const pictureUrl = verifiedIdentity.picture;
    const now = new Date().toISOString();

    // 1. Prefer exact google_sub match
    let user = await db
      .prepare('SELECT * FROM users WHERE google_sub = ? LIMIT 1')
      .bind(googleSub)
      .first<UserRow>();

    // 2. Otherwise check email match with strict anti-takeover verification
    if (!user) {
      const emailUser = await db
        .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
        .bind(email)
        .first<UserRow>();

      if (emailUser) {
        if (emailUser.google_sub && emailUser.google_sub !== googleSub) {
          return jsonResponse({ error: 'Email ini sudah tertaut ke akun Google yang berbeda.' }, 409);
        }

        const linkPassword = typeof body?.linkPassword === 'string' ? body.linkPassword : '';
        const isEmailUnverified = (emailUser.email_verified ?? 0) === 0;

        if (linkPassword) {
          const linkRateKey = `google-link:${emailUser.id}`;
          const linkLimit = await checkRateLimitByKey(linkRateKey, db);
          if (!linkLimit.allowed) {
            return jsonResponse(
              { error: 'Terlalu banyak percobaan kata sandi salah. Coba lagi dalam 15 menit.' },
              429
            );
          }

          const pwValid = await verifyPasswordHash(
            linkPassword,
            emailUser.password_hash,
            emailUser.password_salt,
            pepper
          );
          if (!pwValid) {
            await recordFailedAttemptByKey(linkRateKey, db, { maxAttempts: 5 });
            return jsonResponse(
              {
                error: 'Kata sandi konfirmasi tidak cocok.',
                requiresPasswordLink: true,
                canClaimUnverified: isEmailUnverified,
              },
              401
            );
          }

          await clearFailedAttemptsByKey(linkRateKey, db);
          user = emailUser;
        } else if (body?.claimUnverifiedEmail === true && isEmailUnverified) {
          // True Google email owner reclaiming an unverified squatted email address:
          // Wipe squatter credentials, passkeys, and detach into a fresh clean family ledger.
          const randomPw = new Uint8Array(32);
          crypto.getRandomValues(randomPw);
          const { hash, salt } = await hashPassword(bytesToBase64Url(randomPw), undefined, pepper);
          const freshFamily = await createUniqueFamily(db, `Keluarga ${displayName}`);
          const freshMemberId = makeEntityId('mem');
          const nextSv = (emailUser.session_version ?? 1) + 1;

          await db
            .prepare('DELETE FROM passkey_credentials WHERE member_id = ?')
            .bind(emailUser.member_id)
            .run();

          await db
            .prepare(
              `UPDATE users
               SET name = ?, password_hash = ?, password_salt = ?, pin_hash = NULL, pin_salt = NULL,
                   avatar_url = ?, google_sub = ?, family_id = ?, member_id = ?, role = 'owner',
                   session_version = ?, email_verified = 1, updated_at = ?
               WHERE id = ?`
            )
            .bind(
              displayName,
              hash,
              salt,
              pictureUrl,
              googleSub,
              freshFamily.id,
              freshMemberId,
              nextSv,
              now,
              emailUser.id
            )
            .run();

          const secret = await resolveSessionSecret(db, context.env);
          const cookie = await createSessionCookie(
            context.request,
            secret,
            freshMemberId,
            displayName,
            {
              userId: emailUser.id,
              email,
              familyId: freshFamily.id,
              role: 'owner',
              sessionVersion: nextSv,
            }
          );

          return jsonResponse(
            {
              ok: true,
              user: {
                id: emailUser.id,
                email,
                name: displayName,
                memberId: freshMemberId,
                role: 'owner',
                avatarUrl: pictureUrl,
                hasPin: false,
              },
              family: {
                id: freshFamily.id,
                name: freshFamily.name,
                inviteCode: freshFamily.invite_code,
              },
            },
            200,
            { 'Set-Cookie': cookie }
          );
        } else {
          return jsonResponse(
            {
              error:
                'Email ini sudah terdaftar menggunakan kata sandi. Masukkan kata sandi Anda untuk menautkan login Google ke pembukuan yang ada.',
              requiresPasswordLink: true,
              canClaimUnverified: isEmailUnverified,
              email,
            },
            409
          );
        }
      }
    }

    if (user) {
      await clearFailedAttemptsByKey(ipRateKey, db);
      const nextAvatar = user.avatar_url || pictureUrl;
      const currentSv = user.session_version ?? 1;
      await db
        .prepare(
          'UPDATE users SET google_sub = ?, avatar_url = ?, email_verified = 1, updated_at = ? WHERE id = ?'
        )
        .bind(googleSub, nextAvatar, now, user.id)
        .run();

      const secret = await resolveSessionSecret(db, context.env);
      const role = user.role === 'member' ? 'member' : 'owner';
      const cookie = await createSessionCookie(
        context.request,
        secret,
        user.member_id,
        user.name,
        {
          userId: user.id,
          email: user.email,
          familyId: user.family_id,
          role,
          sessionVersion: currentSv,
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

      const defaultFamilyName = `Keluarga ${displayName}`;
      if ((userCount?.total ?? 0) === 0 && hasLegacyLedger) {
        family = await getOrCreateFamily(db, DEFAULT_FAMILY_ID, defaultFamilyName);
      } else {
        family = await createUniqueFamily(db, defaultFamilyName);
      }
    }

    const randomPw = new Uint8Array(32);
    crypto.getRandomValues(randomPw);
    const { hash, salt } = await hashPassword(bytesToBase64Url(randomPw), undefined, pepper);
    const userId = makeEntityId('usr');
    const memberId = makeEntityId('mem');

    await db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, pin_hash, pin_salt, avatar_url, google_sub, family_id, member_id, role, session_version, email_verified, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
      )
      .bind(userId, email, displayName, hash, salt, pictureUrl, googleSub, family.id, memberId, role, now, now)
      .run();

    const secret = await resolveSessionSecret(db, context.env);
    const cookie = await createSessionCookie(
      context.request,
      secret,
      memberId,
      displayName,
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
    console.error('[auth/google] error:', err);
    return jsonResponse({ error: 'Gagal memproses login Google. Coba beberapa saat lagi.' }, 500);
  }
};
