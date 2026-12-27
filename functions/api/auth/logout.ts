import { clearSessionCookie, jsonResponse, type PagesContext } from '../../lib/auth';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': clearSessionCookie(context.request) }
  );
};
