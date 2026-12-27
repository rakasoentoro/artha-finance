import {
  getOrCreateAuthConfig,
  jsonResponse,
  verifySession,
  type PagesContext,
  type PasskeyRow,
} from '../lib/auth';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({
      cloudSyncAvailable: false,
      pinConfigured: false,
      hasPasskeys: false,
      authenticated: false,
      authorized: false,
      memberId: null,
      memberName: null,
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

    const sessionRes = await verifySession(context.request, db);
    if (!sessionRes.valid) {
      return jsonResponse({
        cloudSyncAvailable: true,
        pinConfigured,
        hasPasskeys,
        authenticated: false,
        authorized: false,
        memberId: null,
        memberName: null,
        passkeys: [],
      });
    }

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
      hasPasskeys,
      authenticated: true,
      authorized: true,
      memberId: sessionRes.session.memberId,
      memberName: sessionRes.session.memberName,
      passkeys,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal memeriksa sesi' },
      500
    );
  }
};
