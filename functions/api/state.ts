import {
  DEFAULT_FAMILY_ID,
  ensureAuthTables,
  jsonResponse,
  verifySession,
  type PagesContext,
  type SessionPayload,
  type UserRow,
} from '../lib/auth';

interface LedgerRow {
  id: string;
  state_json: string;
  version: number;
  updated_by: string | null;
  updated_at: string;
}

const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;

async function ensureLedgerTable(db: NonNullable<PagesContext['env']['DB']>): Promise<void> {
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

async function resolveLedgerId(
  db: NonNullable<PagesContext['env']['DB']>,
  session: SessionPayload
): Promise<string> {
  if (session.userId) {
    await ensureAuthTables(db);
    const dbUser = await db
      .prepare('SELECT family_id FROM users WHERE id = ?')
      .bind(session.userId)
      .first<Pick<UserRow, 'family_id'>>();
    if (dbUser?.family_id) return dbUser.family_id;
  }
  return session.familyId || DEFAULT_FAMILY_ID;
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({ cloudSyncAvailable: false, error: 'D1 database binding not configured' }, 503);
  }

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    await ensureLedgerTable(db);
    const ledgerId = await resolveLedgerId(db, sessionRes.session);
    const row = await db
      .prepare('SELECT id, state_json, version, updated_by, updated_at FROM family_ledger WHERE id = ?')
      .bind(ledgerId)
      .first<LedgerRow>();

    if (!row) {
      return jsonResponse({
        cloudSyncAvailable: true,
        initialized: false,
        familyId: ledgerId,
        state: null,
        version: 0,
        updatedBy: null,
        updatedAt: null,
      });
    }

    return jsonResponse({
      cloudSyncAvailable: true,
      initialized: true,
      familyId: ledgerId,
      state: JSON.parse(row.state_json),
      version: row.version,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to load family ledger' },
      500
    );
  }
};

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({ cloudSyncAvailable: false, error: 'D1 database binding not configured' }, 503);
  }

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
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
    };

    if (
      !parsed?.state ||
      !Array.isArray(parsed.state.accounts) ||
      !Array.isArray(parsed.state.transactions) ||
      !Array.isArray(parsed.state.categories)
    ) {
      return jsonResponse({ error: 'Invalid family ledger payload' }, 400);
    }

    await ensureLedgerTable(db);
    const ledgerId = await resolveLedgerId(db, sessionRes.session);

    const actor = sessionRes.session.memberName || 'Anggota Keluarga';
    const nowIso = new Date().toISOString();
    const stateJson = JSON.stringify(parsed.state);

    const existing = await db
      .prepare('SELECT version FROM family_ledger WHERE id = ?')
      .bind(ledgerId)
      .first<{ version: number }>();

    if (!existing) {
      await db
        .prepare(
          'INSERT INTO family_ledger (id, state_json, version, updated_by, updated_at) VALUES (?, ?, 1, ?, ?)'
        )
        .bind(ledgerId, stateJson, actor, nowIso)
        .run();

      return jsonResponse({ ok: true, familyId: ledgerId, version: 1, updatedBy: actor, updatedAt: nowIso });
    }

    const nextVersion = existing.version + 1;
    await db
      .prepare(
        'UPDATE family_ledger SET state_json = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ?'
      )
      .bind(stateJson, nextVersion, actor, nowIso, ledgerId)
      .run();

    return jsonResponse({ ok: true, familyId: ledgerId, version: nextVersion, updatedBy: actor, updatedAt: nowIso });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to save family ledger' },
      500
    );
  }
};

