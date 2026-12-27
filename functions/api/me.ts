import {
  DEFAULT_FAMILY_ID,
  getFamilyConnectedAccounts,
  getOrCreateAuthConfig,
  getOrCreateFamily,
  jsonResponse,
  verifySession,
  type PagesContext,
  type PasskeyRow,
  type UserRow,
} from '../lib/auth';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({
      cloudSyncAvailable: false,
      pinConfigured: false,
      hasUsers: false,
      hasPasskeys: false,
      authenticated: false,
      authorized: false,
      memberId: null,
      memberName: null,
      user: null,
      family: null,
      passkeys: [],
    });
  }

  try {
    const config = await getOrCreateAuthConfig(db);
    const pinConfigured = Boolean(config.pin_hash && config.pin_salt);

    const countRow = await db
      .prepare('SELECT COUNT(*) as total FROM passkey_credentials')
      .bind()
      .first<{ total: number }>();
    const hasPasskeys = (countRow?.total ?? 0) > 0;

    const userCountRow = await db
      .prepare('SELECT COUNT(*) as total FROM users')
      .bind()
      .first<{ total: number }>();
    const hasUsers = (userCountRow?.total ?? 0) > 0;

    const sessionRes = await verifySession(context.request, db);
    if (!sessionRes.valid) {
      return jsonResponse({
        cloudSyncAvailable: true,
        pinConfigured,
        hasUsers,
        hasPasskeys,
        authenticated: false,
        authorized: false,
        memberId: null,
        memberName: null,
        user: null,
        family: null,
        passkeys: [],
      });
    }

    let userInfo: {
      id: string;
      email: string;
      name: string;
      memberId: string;
      role: 'owner' | 'member';
    } | null = null;
    let activeFamilyId = sessionRes.session.familyId || DEFAULT_FAMILY_ID;
    let activeMemberId = sessionRes.session.memberId;
    let activeMemberName = sessionRes.session.memberName;

    if (sessionRes.session.userId) {
      const dbUser = await db
        .prepare('SELECT id, email, name, family_id, member_id, role FROM users WHERE id = ?')
        .bind(sessionRes.session.userId)
        .first<Pick<UserRow, 'id' | 'email' | 'name' | 'family_id' | 'member_id' | 'role'>>();

      if (dbUser) {
        activeFamilyId = dbUser.family_id;
        activeMemberId = dbUser.member_id;
        activeMemberName = dbUser.name;
        userInfo = {
          id: dbUser.id,
          email: dbUser.email,
          name: dbUser.name,
          memberId: dbUser.member_id,
          role: dbUser.role === 'member' ? 'member' : 'owner',
        };
      }
    }

    const familyRow = await getOrCreateFamily(
      db,
      activeFamilyId,
      userInfo ? `Keluarga ${userInfo.name}` : 'Keluarga Artha'
    );
    const connectedAccounts = await getFamilyConnectedAccounts(db, activeFamilyId);

    const keysRes = await db
      .prepare(
        `SELECT id, member_id, member_name, device_name, credential_device_type, credential_backed_up, registered_at, last_used_at
         FROM passkey_credentials ORDER BY registered_at DESC`
      )
      .bind()
      .all<Pick<PasskeyRow, 'id' | 'member_id' | 'member_name' | 'device_name' | 'credential_device_type' | 'credential_backed_up' | 'registered_at' | 'last_used_at'>>();

    const passkeys = (keysRes.results ?? []).map((row) => ({
      id: row.id,
      memberId: row.member_id,
      memberName: row.member_name,
      deviceName: row.device_name,
      deviceType: row.credential_device_type,
      backedUp: Boolean(row.credential_backed_up),
      registeredAt: row.registered_at,
      lastUsedAt: row.last_used_at,
    }));

    return jsonResponse({
      cloudSyncAvailable: true,
      pinConfigured,
      hasUsers,
      hasPasskeys,
      authenticated: true,
      authorized: true,
      memberId: activeMemberId,
      memberName: activeMemberName,
      user: userInfo,
      family: {
        id: familyRow.id,
        name: familyRow.name,
        inviteCode: familyRow.invite_code,
        connectedAccounts,
      },
      passkeys,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memeriksa sesi' },
      500
    );
  }
};

