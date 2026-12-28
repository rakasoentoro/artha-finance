import {
  DEFAULT_FAMILY_ID,
  enforceSameOriginMutation,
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
const MAX_TRANSACTIONS = 25_000;
const MAX_ACCOUNTS = 200;
const MAX_AVATAR_LEN = 220_000;
const SAFE_DATA_AVATAR_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const SAFE_GOOGLE_AVATAR_RE = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i;

function isValidCalendarYMD(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isSafeAvatarUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url || url.length > MAX_AVATAR_LEN) return false;
  return SAFE_DATA_AVATAR_RE.test(url) || SAFE_GOOGLE_AVATAR_RE.test(url);
}

function isSafeGoogleSheetsUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'docs.google.com' &&
      parsed.pathname.startsWith('/spreadsheets/')
    );
  } catch {
    return false;
  }
}

function validateAndSanitizeLedgerState(rawState: unknown): {
  valid: true;
  sanitized: Record<string, unknown>;
} | {
  valid: false;
  error: string;
} {
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) {
    return { valid: false, error: 'Format data pembukuan tidak valid.' };
  }

  const s = rawState as Record<string, unknown>;
  if (!Array.isArray(s.accounts) || !Array.isArray(s.transactions) || !Array.isArray(s.categories)) {
    return { valid: false, error: 'Struktur rekening, transaksi, atau kategori tidak valid.' };
  }

  if (s.accounts.length > MAX_ACCOUNTS || s.transactions.length > MAX_TRANSACTIONS) {
    return { valid: false, error: 'Jumlah entri melebihi batas aman penyimpanan.' };
  }

  for (const acc of s.accounts) {
    if (!acc || typeof acc !== 'object') {
      return { valid: false, error: 'Data rekening rusak.' };
    }
    const a = acc as Record<string, unknown>;
    if (
      typeof a.id !== 'string' ||
      typeof a.name !== 'string' ||
      typeof a.initialBalance !== 'number' ||
      !Number.isFinite(a.initialBalance)
    ) {
      return { valid: false, error: 'Saldo awal atau identitas rekening tidak valid.' };
    }
  }

  for (const tx of s.transactions) {
    if (!tx || typeof tx !== 'object') {
      return { valid: false, error: 'Data transaksi rusak.' };
    }
    const t = tx as Record<string, unknown>;
    if (
      typeof t.id !== 'string' ||
      (t.type !== 'income' && t.type !== 'expense' && t.type !== 'transfer') ||
      typeof t.amount !== 'number' ||
      !Number.isFinite(t.amount) ||
      t.amount <= 0 ||
      t.amount > 1_000_000_000_000 ||
      !isValidCalendarYMD(t.date)
    ) {
      return { valid: false, error: 'Nominal atau tanggal transaksi tidak valid.' };
    }
  }

  const sanitizedMembers = Array.isArray(s.members)
    ? s.members.slice(0, 50).map((mem) => {
        if (!mem || typeof mem !== 'object') return mem;
        const m = { ...(mem as Record<string, unknown>) };
        if (m.avatarUrl !== undefined && !isSafeAvatarUrl(m.avatarUrl)) {
          delete m.avatarUrl;
        }
        return m;
      })
    : undefined;

  let sanitizedSettings = s.settings;
  if (s.settings && typeof s.settings === 'object' && !Array.isArray(s.settings)) {
    const cfg = { ...(s.settings as Record<string, unknown>) };
    if (cfg.spreadsheetUrl !== undefined && !isSafeGoogleSheetsUrl(cfg.spreadsheetUrl)) {
      delete cfg.spreadsheetUrl;
    }
    sanitizedSettings = cfg;
  }

  return {
    valid: true,
    sanitized: {
      ...s,
      ...(sanitizedMembers ? { members: sanitizedMembers } : {}),
      ...(sanitizedSettings ? { settings: sanitizedSettings } : {}),
    },
  };
}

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

  const sessionRes = await verifySession(context.request, db, context.env);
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
    console.error('[api/state GET] error:', err);
    return jsonResponse({ error: 'Gagal memuat pembukuan keluarga.' }, 500);
  }
};

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) {
    return jsonResponse({ cloudSyncAvailable: false, error: 'D1 database binding not configured' }, 503);
  }

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' }, 401);
  }

  try {
    const rawText = await context.request.text();
    const utf8Bytes = new TextEncoder().encode(rawText).byteLength;
    if (utf8Bytes > MAX_PAYLOAD_BYTES) {
      return jsonResponse({ error: 'Ukuran data pembukuan melebihi batas 2 MiB.' }, 413);
    }

    const parsed = JSON.parse(rawText) as {
      state?: unknown;
      expectedVersion?: number;
    };

    const validation = validateAndSanitizeLedgerState(parsed?.state);
    if (!validation.valid) {
      return jsonResponse({ error: validation.error }, 400);
    }

    await ensureLedgerTable(db);
    const ledgerId = await resolveLedgerId(db, sessionRes.session);

    const actor = sessionRes.session.memberName || 'Anggota Keluarga';
    const nowIso = new Date().toISOString();
    const stateJson = JSON.stringify(validation.sanitized);
    const hasExpectedVersion =
      typeof parsed.expectedVersion === 'number' && Number.isInteger(parsed.expectedVersion);

    const existing = await db
      .prepare('SELECT state_json, version, updated_by, updated_at FROM family_ledger WHERE id = ?')
      .bind(ledgerId)
      .first<Omit<LedgerRow, 'id'>>();

    if (!existing) {
      if (hasExpectedVersion && parsed.expectedVersion !== 0) {
        return jsonResponse(
          {
            error: 'Status pembukuan berubah di perangkat lain. Memuat ulang data terbaru.',
            conflict: true,
            familyId: ledgerId,
            state: null,
            version: 0,
            updatedBy: null,
            updatedAt: null,
          },
          409
        );
      }

      try {
        await db
          .prepare(
            'INSERT INTO family_ledger (id, state_json, version, updated_by, updated_at) VALUES (?, ?, 1, ?, ?)'
          )
          .bind(ledgerId, stateJson, actor, nowIso)
          .run();

        return jsonResponse({
          ok: true,
          familyId: ledgerId,
          version: 1,
          updatedBy: actor,
          updatedAt: nowIso,
        });
      } catch {
        // Concurrent initial INSERT race: return 409 with the winning state
        const latest = await db
          .prepare('SELECT state_json, version, updated_by, updated_at FROM family_ledger WHERE id = ?')
          .bind(ledgerId)
          .first<Omit<LedgerRow, 'id'>>();

        if (latest) {
          return jsonResponse(
            {
              error: 'Pembukuan baru saja dibuat dari perangkat lain.',
              conflict: true,
              familyId: ledgerId,
              state: JSON.parse(latest.state_json),
              version: latest.version,
              updatedBy: latest.updated_by,
              updatedAt: latest.updated_at,
            },
            409
          );
        }
        throw new Error('Ledger initialization conflict');
      }
    }

    if (hasExpectedVersion) {
      const nextVersion = parsed.expectedVersion! + 1;
      const updateRes = await db
        .prepare(
          'UPDATE family_ledger SET state_json = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?'
        )
        .bind(stateJson, nextVersion, actor, nowIso, ledgerId, parsed.expectedVersion!)
        .run();

      if ((updateRes.meta?.changes ?? 0) === 0) {
        const latest = await db
          .prepare('SELECT state_json, version, updated_by, updated_at FROM family_ledger WHERE id = ?')
          .bind(ledgerId)
          .first<Omit<LedgerRow, 'id'>>();

        return jsonResponse(
          {
            error: 'Pembukuan baru saja diperbarui oleh pasangan / perangkat lain.',
            conflict: true,
            familyId: ledgerId,
            state: latest ? JSON.parse(latest.state_json) : JSON.parse(existing.state_json),
            version: latest?.version ?? existing.version,
            updatedBy: latest?.updated_by ?? existing.updated_by,
            updatedAt: latest?.updated_at ?? existing.updated_at,
          },
          409
        );
      }

      return jsonResponse({
        ok: true,
        familyId: ledgerId,
        version: nextVersion,
        updatedBy: actor,
        updatedAt: nowIso,
      });
    }

    // Fallback when client omits expectedVersion
    const nextVersion = existing.version + 1;
    await db
      .prepare(
        'UPDATE family_ledger SET state_json = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ?'
      )
      .bind(stateJson, nextVersion, actor, nowIso, ledgerId)
      .run();

    return jsonResponse({
      ok: true,
      familyId: ledgerId,
      version: nextVersion,
      updatedBy: actor,
      updatedAt: nowIso,
    });
  } catch (err) {
    console.error('[api/state PUT] error:', err);
    return jsonResponse({ error: 'Gagal menyimpan pembukuan keluarga.' }, 500);
  }
};
