interface D1DatabaseLike {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<{ meta?: { changes?: number } }>;
    };
  };
}

interface Env {
  DB?: D1DatabaseLike;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface LedgerRow {
  id: string;
  state_json: string;
  version: number;
  updated_by: string | null;
  updated_at: string;
}

const LEDGER_ID = 'family-primary';
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MiB safety cap

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function ensureTable(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS family_ledger (
        id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        updated_by TEXT,
        updated_at TEXT NOT NULL
      )`
    )
    .bind()
    .run();
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({ cloudSyncAvailable: false, error: 'D1 database binding not configured' }, 503);
  }

  try {
    await ensureTable(db);
    const row = await db
      .prepare('SELECT id, state_json, version, updated_by, updated_at FROM family_ledger WHERE id = ?')
      .bind(LEDGER_ID)
      .first<LedgerRow>();

    if (!row) {
      return jsonResponse({
        cloudSyncAvailable: true,
        initialized: false,
        state: null,
        version: 0,
        updatedBy: null,
        updatedAt: null,
      });
    }

    return jsonResponse({
      cloudSyncAvailable: true,
      initialized: true,
      state: JSON.parse(row.state_json),
      version: row.version,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
    });
  } catch (err) {
    return jsonResponse(
      {
        cloudSyncAvailable: true,
        error: err instanceof Error ? err.message : 'Failed to load family ledger',
      },
      500
    );
  }
};

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({ cloudSyncAvailable: false, error: 'D1 database binding not configured' }, 503);
  }

  try {
    const rawText = await context.request.text();
    if (rawText.length > MAX_PAYLOAD_BYTES) {
      return jsonResponse({ error: 'Payload exceeds 2 MiB limit' }, 413);
    }

    const parsed = JSON.parse(rawText) as {
      state?: {
        accounts?: unknown[];
        transactions?: unknown[];
        categories?: unknown[];
      };
      baseVersion?: number;
    };

    if (
      !parsed?.state ||
      !Array.isArray(parsed.state.accounts) ||
      !Array.isArray(parsed.state.transactions) ||
      !Array.isArray(parsed.state.categories)
    ) {
      return jsonResponse({ error: 'Invalid family ledger payload' }, 400);
    }

    await ensureTable(db);

    const actorEmail =
      context.request.headers.get('Cf-Access-Authenticated-User-Email') ?? 'anggota-keluarga';
    const nowIso = new Date().toISOString();
    const stateJson = JSON.stringify(parsed.state);

    const existing = await db
      .prepare('SELECT version FROM family_ledger WHERE id = ?')
      .bind(LEDGER_ID)
      .first<{ version: number }>();

    if (!existing) {
      await db
        .prepare(
          'INSERT INTO family_ledger (id, state_json, version, updated_by, updated_at) VALUES (?, ?, 1, ?, ?)'
        )
        .bind(LEDGER_ID, stateJson, actorEmail, nowIso)
        .run();

      return jsonResponse({
        ok: true,
        version: 1,
        updatedBy: actorEmail,
        updatedAt: nowIso,
      });
    }

    const nextVersion = existing.version + 1;
    await db
      .prepare(
        'UPDATE family_ledger SET state_json = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ?'
      )
      .bind(stateJson, nextVersion, actorEmail, nowIso, LEDGER_ID)
      .run();

    return jsonResponse({
      ok: true,
      version: nextVersion,
      updatedBy: actorEmail,
      updatedAt: nowIso,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to save family ledger' },
      500
    );
  }
};
