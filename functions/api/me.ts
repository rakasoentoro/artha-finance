interface D1DatabaseLike {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
}

interface Env {
  DB?: D1DatabaseLike;
  ALLOWED_EMAILS?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const DEFAULT_ALLOWED_EMAILS = ['sweetylatte91@gmail.com', 'rakasoentoro@gmail.com'];

function parseAllowedEmails(raw?: string): Set<string> {
  const list = raw
    ? raw
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : DEFAULT_ALLOWED_EMAILS;
  return new Set(list);
}

/**
 * Verifies Cloudflare Access authenticated email header against the strict
 * family allowlist and reports whether Cloudflare D1 cloud sync is active.
 */
export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const emailHeader = context.request.headers.get('Cf-Access-Authenticated-User-Email');
  const jwtHeader = context.request.headers.get('Cf-Access-Jwt-Assertion');
  const email = emailHeader ? emailHeader.trim().toLowerCase() : null;
  const allowed = parseAllowedEmails(context.env?.ALLOWED_EMAILS);
  const authenticated = Boolean(email && jwtHeader);
  const authorized = Boolean(authenticated && email && allowed.has(email));
  const cloudSyncAvailable = Boolean(context.env && context.env.DB);

  return new Response(
    JSON.stringify({
      authenticated,
      authorized,
      email: authorized ? email : null,
      cloudSyncAvailable,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
};
