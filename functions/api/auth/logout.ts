import {
  clearSessionCookies,
  enforceSameOriginMutation,
  jsonResponse,
  verifySession,
  type PagesContext,
} from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request, { requireJson: false });
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (db) {
    try {
      const sessionRes = await verifySession(context.request, db, context.env);
      if (sessionRes.valid && sessionRes.session.userId) {
        await db
          .prepare(
            'UPDATE users SET session_version = COALESCE(session_version, 1) + 1, updated_at = ? WHERE id = ?'
          )
          .bind(new Date().toISOString(), sessionRes.session.userId)
          .run();
      }
    } catch (err) {
      console.error('[auth/logout] session revoke error:', err);
    }
  }

  const isHttps = new URL(context.request.url).protocol === 'https:';
  const headers: Record<string, string | string[]> = {
    'Set-Cookie': clearSessionCookies(context.request),
  };
  if (isHttps) {
    headers['Clear-Site-Data'] = '"cookies", "storage"';
  }

  return jsonResponse({ ok: true }, 200, headers);
};
