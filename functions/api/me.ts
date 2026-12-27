interface Env {
  DB?: D1DatabaseLike;
}

interface D1DatabaseLike {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
}

interface PagesContext {
  request: Request;
  env: Env;
}

/**
 * Returns the authenticated family member identity from Cloudflare Access headers
 * and reports whether the Cloudflare D1 database binding is active.
 */
export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const email = context.request.headers.get('Cf-Access-Authenticated-User-Email');
  const cloudSyncAvailable = Boolean(context.env && context.env.DB);

  return new Response(
    JSON.stringify({
      authenticated: Boolean(email),
      email: email ?? null,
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
