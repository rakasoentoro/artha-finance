import { jsonResponse, verifySession, type PagesContext } from '../../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
  }

  try {
    const body = (await context.request.json()) as { id?: string };
    if (!body?.id || typeof body.id !== 'string') {
      return jsonResponse({ error: 'ID passkey tidak valid.' }, 400);
    }
    await db.prepare('DELETE FROM passkey_credentials WHERE id = ?').bind(body.id).run();
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal menghapus passkey.' },
      500
    );
  }
};
