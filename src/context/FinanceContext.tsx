import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  CloudSessionInfo,
  ColorSchemePreference,
  FamilyMember,
  FinanceState,
  RecurringItem,
  SavingsGoal,
  ToastMessage,
  Transaction,
} from '../types/finance';
import { createEmptyState, createSeedState, DEFAULT_MEMBERS } from '../data/seedData';
import { advanceDueDate, getTodayYMD } from '../utils/format';
import { signOutFirebaseAuth } from '../utils/firebaseAuth';
import { clearPersistedLockState, clearUserLockRecord } from '../utils/appLock';
import {
  SHARED_POOL_MEMBER_ID,
  ensureSharedKasInState,
  getSharedMemberIds,
  isSharedAccount,
} from '../utils/sharedKas';

const STORAGE_KEY = 'artha-finance-family-v3';
const THEME_KEY = 'artha-color-scheme';
const CLOUD_MODE_KEY = 'artha_cloud_mode';
export const LAST_USER_KEY = 'artha_last_user';

export interface RememberedUser {
  email: string;
  name: string;
  avatarUrl?: string | null;
  hasPin?: boolean;
}

function getCloudModeFlag(): 'authenticated' | 'locked' | null {
  try {
    const val = localStorage.getItem(CLOUD_MODE_KEY);
    if (val === 'authenticated' || val === 'locked') return val;
  } catch {
    // Ignore storage errors
  }
  return null;
}

function setCloudModeFlag(mode: 'authenticated' | 'locked'): void {
  try {
    localStorage.setItem(CLOUD_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

// oxlint-disable-next-line react/only-export-components
export function getRememberedUser(): RememberedUser | null {
  try {
    const raw = localStorage.getItem(LAST_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RememberedUser;
    if (parsed && typeof parsed.email === 'string' && parsed.email.includes('@')) return parsed;
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveRememberedUser(user: RememberedUser | null): void {
  try {
    if (!user) {
      localStorage.removeItem(LAST_USER_KEY);
      return;
    }
    localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage errors
  }
}

function applyColorScheme(pref: ColorSchemePreference): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
  try {
    if (pref === 'system') {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, pref);
    }
  } catch {
    // Ignore storage access errors in restricted modes
  }
}

function sortTransactionsDesc(list: Transaction[]): Transaction[] {
  return [...list].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  );
}

/**
 * Union-merge concurrent family states on HTTP 409 version conflicts so
 * newly added transactions/accounts from one spouse never overwrite the other's.
 */
function mergeById<T extends { id: string }>(serverItems: T[], localItems: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of serverItems) {
    map.set(item.id, item);
  }
  for (const local of localItems) {
    if (!map.has(local.id)) {
      map.set(local.id, local);
    }
  }
  return Array.from(map.values());
}

function mergeConcurrentStates(serverState: FinanceState, localState: FinanceState): FinanceState {
  const mergedMembers = mergeById(serverState.members, localState.members);
  const mergedAccounts = mergeById(serverState.accounts, localState.accounts);
  const ensured = ensureSharedKasInState(mergedMembers, mergedAccounts);

  return {
    members: ensured.members,
    accounts: ensured.accounts,
    categories: mergeById(serverState.categories, localState.categories),
    transactions: sortTransactionsDesc(mergeById(serverState.transactions, localState.transactions)),
    budgets: mergeById(serverState.budgets, localState.budgets),
    goals: mergeById(serverState.goals, localState.goals),
    recurring: mergeById(serverState.recurring, localState.recurring),
    settings: {
      ...serverState.settings,
      privacyMode: localState.settings.privacyMode,
      colorScheme: localState.settings.colorScheme,
    },
  };
}

function normalizeFinanceStateWithMeta(raw: Partial<FinanceState>): {
  state: FinanceState;
  sharedKasMutated: boolean;
} {
  const fallback = createSeedState();
  const rawMembers: FamilyMember[] =
    Array.isArray(raw.members) && raw.members.length > 0 ? raw.members : DEFAULT_MEMBERS;
  const fallbackMemberId =
    rawMembers.find((m) => !m.isSharedPool && m.id !== SHARED_POOL_MEMBER_ID)?.id ??
    rawMembers[0]?.id ??
    'mem-raka';

  const rawAccounts: Account[] = Array.isArray(raw.accounts)
    ? raw.accounts.map((acc) => ({
        ...acc,
        ownerMemberId: acc.ownerMemberId || fallbackMemberId,
      }))
    : fallback.accounts;

  const ensured = ensureSharedKasInState(rawMembers, rawAccounts);
  const members = ensured.members;
  const accounts = ensured.accounts;

  const accountOwnerMap = new Map(accounts.map((a) => [a.id, a.ownerMemberId]));

  const transactions: Transaction[] = Array.isArray(raw.transactions)
    ? raw.transactions.map((tx) => ({
        ...tx,
        memberId: tx.memberId || accountOwnerMap.get(tx.accountId) || fallbackMemberId,
      }))
    : fallback.transactions;

  const settings: AppSettings = {
    ...fallback.settings,
    ...(raw.settings ?? {}),
    familyName: raw.settings?.familyName || 'Keluarga Artha',
    activeMemberId: raw.settings?.activeMemberId || fallbackMemberId,
  };

  return {
    state: {
      members,
      accounts,
      categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : fallback.categories,
      transactions,
      budgets: Array.isArray(raw.budgets) ? raw.budgets : fallback.budgets,
      goals: Array.isArray(raw.goals) ? raw.goals : fallback.goals,
      recurring: Array.isArray(raw.recurring) ? raw.recurring : fallback.recurring,
      settings,
    },
    sharedKasMutated: ensured.changed,
  };
}

// oxlint-disable-next-line react/only-export-components
export function normalizeFinanceState(raw: Partial<FinanceState>): FinanceState {
  return normalizeFinanceStateWithMeta(raw).state;
}

function loadInitialState(): FinanceState {
  try {
    // Security fix (AF-03): never hydrate residual sensitive storage when cloud session is locked
    if (getCloudModeFlag() === 'locked') {
      localStorage.removeItem(STORAGE_KEY);
      return createEmptyState();
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.transactions)) {
        return normalizeFinanceState(parsed);
      }
    }
  } catch {
    // Fall back to seed data
  }
  return createSeedState();
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface DeleteMemberOptions {
  deleteOwnedAccounts?: boolean;
  reassignToMemberId?: string;
}

export interface DeleteAccountOptions {
  forceDeleteTransactions?: boolean;
}

interface FinanceContextValue {
  state: FinanceState;
  cloudSession: CloudSessionInfo;
  syncFromCloud: () => Promise<void>;
  logoutCloudSession: () => Promise<void>;
  updateUserAvatar: (avatarUrl: string | null) => Promise<boolean>;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Family Members
  addMember: (member: Omit<FamilyMember, 'id'>) => void;
  updateMember: (id: string, patch: Partial<Omit<FamilyMember, 'id'>>) => void;
  deleteMember: (id: string, options?: DeleteMemberOptions) => boolean;

  // Transactions
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  addTransactionsBulk: (items: Omit<Transaction, 'id' | 'createdAt'>[]) => void;
  updateTransaction: (id: string, tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  deleteTransaction: (id: string) => void;

  // Accounts
  addAccount: (acc: Omit<Account, 'id'>) => void;
  updateAccount: (id: string, acc: Partial<Omit<Account, 'id'>>) => void;
  deleteAccount: (id: string, options?: DeleteAccountOptions) => boolean;

  // Budgets
  upsertBudget: (budget: Omit<Budget, 'id'> & { id?: string }) => void;
  deleteBudget: (id: string) => void;

  // Goals
  addGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  updateGoal: (id: string, goal: Partial<Omit<SavingsGoal, 'id'>>) => void;
  deleteGoal: (id: string) => void;
  contributeToGoal: (goalId: string, amount: number, fromAccountId: string, toAccountId?: string) => void;

  // Recurring
  addRecurring: (item: Omit<RecurringItem, 'id'>) => void;
  updateRecurring: (id: string, item: Partial<Omit<RecurringItem, 'id'>>) => void;
  deleteRecurring: (id: string) => void;
  recordRecurringPayment: (id: string) => void;

  // Categories
  addCategory: (cat: Omit<Category, 'id'>) => void;

  // Settings & Data
  updateSettings: (patch: Partial<AppSettings>) => void;
  togglePrivacyMode: () => void;
  importState: (data: FinanceState) => void;
  clearAllData: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FinanceState>(loadInitialState);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cloudSession, setCloudSession] = useState<CloudSessionInfo>({
    checking: true,
    cloudSyncAvailable: false,
    offlineLocked: false,
    pinConfigured: false,
    hasUsers: false,
    hasPasskeys: false,
    googleClientId: null,
    authenticated: false,
    authorized: false,
    memberId: null,
    memberName: null,
    user: null,
    family: null,
    passkeys: [],
    status: 'local',
    lastSyncedAt: null,
    lastUpdatedBy: null,
  });

  const cloudReadyRef = useRef(false);
  const cloudVersionRef = useRef(0);
  const skipNextUploadRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeUserIdRef.current = cloudSession.user?.id ?? cloudSession.memberId ?? null;
  }, [cloudSession.user?.id, cloudSession.memberId]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Persist locally ONLY when not in a locked cloud state
  useEffect(() => {
    if (getCloudModeFlag() === 'locked') return;
    if (cloudSession.cloudSyncAvailable && !cloudSession.authorized) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, cloudSession.cloudSyncAvailable, cloudSession.authorized]);

  // Upload to Cloudflare D1 with Optimistic Concurrency Control (AF-06)
  const uploadStateToCloud = useCallback(
    async function uploadImpl(nextState: FinanceState, isRetry = false): Promise<void> {
      setCloudSession((prev) => ({ ...prev, status: 'syncing' }));
      try {
        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: nextState,
            expectedVersion: cloudVersionRef.current,
          }),
        });

        if (res.status === 409 && !isRetry) {
          const conflict = (await res.json()) as {
            state?: Partial<FinanceState> | null;
            version?: number;
            updatedAt?: string | null;
            updatedBy?: string | null;
          };
          if (typeof conflict.version === 'number') {
            cloudVersionRef.current = conflict.version;
          }
          if (conflict.state) {
            const serverNormalized = normalizeFinanceState(conflict.state);
            const merged = mergeConcurrentStates(serverNormalized, nextState);
            skipNextUploadRef.current = true;
            setState(merged);
            pushToast({
              title: 'Sinkronisasi otomatis digabungkan',
              description: conflict.updatedBy
                ? `Digabung dengan pembaruan terbaru dari ${conflict.updatedBy}.`
                : 'Digabung dengan perubahan dari perangkat lain.',
              variant: 'info',
            });
            await uploadImpl(merged, true);
            return;
          }
        }

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          version?: number;
          updatedAt?: string;
          updatedBy?: string;
        };
        if (typeof data.version === 'number') {
          cloudVersionRef.current = data.version;
        }
        setCloudSession((prev) => ({
          ...prev,
          status: 'synced',
          lastSyncedAt: data.updatedAt ?? new Date().toISOString(),
          lastUpdatedBy: data.updatedBy ?? prev.lastUpdatedBy,
        }));
      } catch {
        setCloudSession((prev) => ({ ...prev, status: 'error' }));
      }
    },
    [pushToast]
  );

  // Debounced auto-push on state mutations when cloud D1 is available
  useEffect(() => {
    if (!cloudReadyRef.current) return;
    if (skipNextUploadRef.current) {
      skipNextUploadRef.current = false;
      return;
    }
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void uploadStateToCloud(state);
    }, 650);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [state, uploadStateToCloud]);

  // Initial session check & D1 shared ledger hydration
  const syncFromCloud = useCallback(async () => {
    try {
      const meRes = await fetch('/api/me', { cache: 'no-store' });
      const contentType = meRes.headers.get('content-type') ?? '';
      if (!meRes.ok || !contentType.includes('application/json')) {
        if (getCloudModeFlag() === 'locked') {
          setCloudSession((prev) => ({
            ...prev,
            checking: false,
            cloudSyncAvailable: true,
            offlineLocked: true,
            authenticated: false,
            authorized: false,
            status: 'error',
          }));
          return;
        }
        setCloudSession((prev) => ({ ...prev, checking: false, cloudSyncAvailable: false, status: 'local' }));
        return;
      }

      const me = (await meRes.json()) as {
        cloudSyncAvailable: boolean;
        pinConfigured: boolean;
        hasUsers?: boolean;
        hasPasskeys: boolean;
        googleClientId?: string | null;
        authenticated: boolean;
        authorized: boolean;
        memberId: string | null;
        memberName: string | null;
        user?: CloudSessionInfo['user'];
        family?: CloudSessionInfo['family'];
        passkeys?: CloudSessionInfo['passkeys'];
      };

      if (!me.cloudSyncAvailable) {
        setCloudSession({
          checking: false,
          cloudSyncAvailable: false,
          offlineLocked: false,
          pinConfigured: false,
          hasUsers: false,
          hasPasskeys: false,
          googleClientId: me.googleClientId ?? null,
          authenticated: false,
          authorized: false,
          memberId: null,
          memberName: null,
          user: null,
          family: null,
          passkeys: [],
          status: 'local',
          lastSyncedAt: null,
          lastUpdatedBy: null,
        });
        return;
      }

      if (!me.authorized) {
        cloudReadyRef.current = false;
        cloudVersionRef.current = 0;
        setCloudModeFlag('locked');
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        skipNextUploadRef.current = true;
        setState(createEmptyState());
        setCloudSession({
          checking: false,
          cloudSyncAvailable: true,
          offlineLocked: false,
          pinConfigured: me.pinConfigured,
          hasUsers: Boolean(me.hasUsers),
          hasPasskeys: me.hasPasskeys,
          googleClientId: me.googleClientId ?? null,
          authenticated: false,
          authorized: false,
          memberId: null,
          memberName: null,
          user: null,
          family: null,
          passkeys: [],
          status: 'local',
          lastSyncedAt: null,
          lastUpdatedBy: null,
        });
        return;
      }

      setCloudModeFlag('authenticated');

      if (me.user) {
        saveRememberedUser({
          email: me.user.email,
          name: me.user.name,
          avatarUrl: me.user.avatarUrl ?? null,
          hasPin: Boolean(me.user.hasPin),
        });
      }

      setCloudSession((prev) => ({
        ...prev,
        checking: false,
        cloudSyncAvailable: true,
        offlineLocked: false,
        pinConfigured: me.pinConfigured,
        hasUsers: Boolean(me.hasUsers),
        hasPasskeys: me.hasPasskeys,
        googleClientId: me.googleClientId ?? null,
        authenticated: true,
        authorized: true,
        memberId: me.memberId,
        memberName: me.memberName,
        user: me.user ?? null,
        family: me.family ?? null,
        passkeys: me.passkeys ?? [],
        status: 'syncing',
      }));

      const stateRes = await fetch('/api/state', { cache: 'no-store' });
      if (!stateRes.ok) throw new Error(`HTTP ${stateRes.status}`);
      const payload = (await stateRes.json()) as {
        initialized: boolean;
        familyId?: string;
        state: Partial<FinanceState> | null;
        version?: number;
        updatedAt: string | null;
        updatedBy: string | null;
      };

      cloudVersionRef.current = payload.version ?? 0;
      cloudReadyRef.current = true;

      if (payload.initialized && payload.state) {
        const { state: normalized, sharedKasMutated } = normalizeFinanceStateWithMeta(payload.state);
        let changed = sharedKasMutated;

        // Sync connected account avatars into family members
        const connectedList = me.family?.connectedAccounts ?? [];
        for (const conn of connectedList) {
          const idx = normalized.members.findIndex(
            (m) => m.id === conn.memberId || (m.email && m.email.toLowerCase() === conn.email.toLowerCase())
          );
          if (idx !== -1 && conn.avatarUrl && normalized.members[idx].avatarUrl !== conn.avatarUrl) {
            normalized.members = normalized.members.map((m, i) =>
              i === idx ? { ...m, avatarUrl: conn.avatarUrl ?? undefined } : m
            );
            changed = true;
          }
        }

        if (me.user) {
          const emailLower = me.user.email.toLowerCase();
          let matched = normalized.members.find(
            (m) => m.id === me.user!.memberId || (m.email && m.email.toLowerCase() === emailLower)
          );
          if (!matched) {
            const palette = ['#3F6F7D', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];
            matched = {
              id: me.user.memberId,
              name: me.user.name,
              roleLabel: me.user.role === 'owner' ? 'Pemilik' : 'Anggota',
              email: me.user.email,
              avatarUrl: me.user.avatarUrl ?? undefined,
              color: palette[normalized.members.length % palette.length],
            };
            normalized.members = [...normalized.members, matched];
            changed = true;
          } else if (me.user.avatarUrl && matched.avatarUrl !== me.user.avatarUrl) {
            matched = { ...matched, avatarUrl: me.user.avatarUrl };
            normalized.members = normalized.members.map((m) => (m.id === matched!.id ? matched! : m));
            changed = true;
          }
          normalized.settings.activeMemberId = matched.id;
          normalized.settings.userName = matched.name;
          if (me.family?.name) {
            normalized.settings.familyName = me.family.name;
          }
        } else if (me.memberId) {
          const matched = normalized.members.find((m) => m.id === me.memberId);
          if (matched) {
            normalized.settings.activeMemberId = matched.id;
            normalized.settings.userName = matched.name;
          }
        }

        skipNextUploadRef.current = !changed;
        setState(normalized);
        setCloudSession({
          checking: false,
          cloudSyncAvailable: true,
          offlineLocked: false,
          pinConfigured: me.pinConfigured,
          hasUsers: Boolean(me.hasUsers),
          hasPasskeys: me.hasPasskeys,
          googleClientId: me.googleClientId ?? null,
          authenticated: true,
          authorized: true,
          memberId: me.memberId,
          memberName: me.memberName,
          user: me.user ?? null,
          family: me.family ?? null,
          passkeys: me.passkeys ?? [],
          status: 'synced',
          lastSyncedAt: payload.updatedAt,
          lastUpdatedBy: payload.updatedBy,
        });
      } else {
        const freshState = me.user
          ? (() => {
              const base = createEmptyState();
              base.members = [
                {
                  id: me.user.memberId,
                  name: me.user.name,
                  roleLabel: me.user.role === 'owner' ? 'Pemilik' : 'Anggota',
                  email: me.user.email,
                  avatarUrl: me.user.avatarUrl ?? undefined,
                  color: '#3F6F7D',
                },
                {
                  id: 'mem-shared',
                  name: 'Kas Bersama',
                  roleLabel: 'Dana Keluarga',
                  color: '#059669',
                  isSharedPool: true,
                },
              ];
              base.settings.activeMemberId = me.user.memberId;
              base.settings.userName = me.user.name;
              base.settings.familyName = me.family?.name || `Keluarga ${me.user.name}`;
              return base;
            })()
          : createEmptyState();

        skipNextUploadRef.current = true;
        setState(freshState);
        void uploadStateToCloud(freshState);
      }
    } catch {
      // Security fix (AF-03): if previously logged out / locked, DO NOT bypass FamilyAuthGate while offline
      if (getCloudModeFlag() === 'locked') {
        setCloudSession((prev) => ({
          ...prev,
          checking: false,
          cloudSyncAvailable: true,
          offlineLocked: true,
          authenticated: false,
          authorized: false,
          status: 'error',
        }));
        return;
      }
      setCloudSession((prev) => ({ ...prev, checking: false, cloudSyncAvailable: false, status: 'local' }));
    }
  }, [uploadStateToCloud]);

  const logoutCloudSession = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    cloudReadyRef.current = false;
    cloudVersionRef.current = 0;
    setCloudModeFlag('locked');

    try {
      clearPersistedLockState();
      if (activeUserIdRef.current) {
        clearUserLockRecord(activeUserIdRef.current);
      }
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LAST_USER_KEY);
      sessionStorage.clear();
    } catch {
      // Ignore storage cleanup errors
    }

    try {
      navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_USER_STATE' });
    } catch {
      // Ignore SW message error
    }

    skipNextUploadRef.current = true;
    setState(createEmptyState());

    await Promise.allSettled([
      signOutFirebaseAuth(),
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
    ]);

    await syncFromCloud();
  }, [syncFromCloud]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void syncFromCloud();
    }, 0);
    const onOnline = () => {
      void syncFromCloud();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [syncFromCloud]);

  // Sync color scheme with meta tag & listen to storage changes across tabs
  useEffect(() => {
    applyColorScheme(state.settings.colorScheme);
  }, [state.settings.colorScheme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const next: ColorSchemePreference =
          e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, colorScheme: next },
        }));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const updateUserAvatar = useCallback(
    async (avatarUrl: string | null): Promise<boolean> => {
      try {
        if (cloudSession.cloudSyncAvailable && cloudSession.user) {
          const res = await fetch('/api/profile/avatar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ avatarUrl }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            pushToast({
              title: 'Gagal menyimpan foto profil',
              description: data.error ?? 'Coba ulangi beberapa saat lagi.',
              variant: 'error',
            });
            return false;
          }
          setCloudSession((prev) => ({
            ...prev,
            user: prev.user ? { ...prev.user, avatarUrl } : null,
            family: prev.family
              ? {
                  ...prev.family,
                  connectedAccounts: prev.family.connectedAccounts.map((c) =>
                    c.id === prev.user?.id ? { ...c, avatarUrl } : c
                  ),
                }
              : null,
          }));
          saveRememberedUser({
            email: cloudSession.user.email,
            name: cloudSession.user.name,
            avatarUrl,
            hasPin: Boolean(cloudSession.user.hasPin),
          });
        }

        const targetMemberId = cloudSession.user?.memberId ?? state.settings.activeMemberId;
        setState((prev) => ({
          ...prev,
          members: prev.members.map((m) =>
            m.id === targetMemberId ? { ...m, avatarUrl: avatarUrl ?? undefined } : m
          ),
        }));
        pushToast({
          title: avatarUrl ? 'Foto profil diperbarui' : 'Foto profil dihapus',
          variant: 'success',
        });
        return true;
      } catch {
        pushToast({ title: 'Gagal mengunggah foto profil', variant: 'error' });
        return false;
      }
    },
    [cloudSession.cloudSyncAvailable, cloudSession.user, state.settings.activeMemberId, pushToast]
  );

  // Family Members
  const addMember = useCallback(
    (member: Omit<FamilyMember, 'id'>) => {
      setState((prev) => ({
        ...prev,
        members: [...prev.members, { ...member, id: makeId('mem') }],
      }));
      pushToast({ title: 'Anggota keluarga ditambahkan', description: member.name, variant: 'success' });
    },
    [pushToast]
  );

  const updateMember = useCallback(
    (id: string, patch: Partial<Omit<FamilyMember, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
      pushToast({ title: 'Profil anggota diperbarui', variant: 'info' });
    },
    [pushToast]
  );

  const deleteMember = useCallback(
    (id: string, options?: DeleteMemberOptions) => {
      const targetMember = state.members.find((m) => m.id === id);
      const isTargetShared = Boolean(
        targetMember && (targetMember.isSharedPool || targetMember.id === SHARED_POOL_MEMBER_ID)
      );
      const sharedCount = state.members.filter(
        (m) => Boolean(m.isSharedPool) || m.id === SHARED_POOL_MEMBER_ID
      ).length;
      if (isTargetShared && sharedCount <= 1) {
        pushToast({
          title: 'Kas Bersama tidak dapat dihapus',
          description: 'Dompet Kas Bersama Keluarga diperlukan agar fitur kas bersama tetap aktif.',
          variant: 'warning',
        });
        return false;
      }

      if (state.members.length <= 1) {
        pushToast({
          title: 'Tidak dapat menghapus',
          description: 'Minimal harus ada satu anggota aktif.',
          variant: 'error',
        });
        return false;
      }

      const ownedAccounts = state.accounts.filter((a) => a.ownerMemberId === id);
      const ownedIds = new Set(ownedAccounts.map((a) => a.id));

      setState((prev) => {
        const remainingMembers = prev.members.filter((m) => m.id !== id);
        const fallbackMember =
          (options?.reassignToMemberId && remainingMembers.find((m) => m.id === options.reassignToMemberId)) ||
          remainingMembers.find((m) => !m.isSharedPool) ||
          remainingMembers[0];

        let nextAccounts = prev.accounts;
        let nextTransactions = prev.transactions;

        if (ownedAccounts.length > 0) {
          if (options?.deleteOwnedAccounts) {
            nextAccounts = prev.accounts.filter((a) => !ownedIds.has(a.id));
            nextTransactions = prev.transactions.filter(
              (t) => !ownedIds.has(t.accountId) && (!t.toAccountId || !ownedIds.has(t.toAccountId))
            );
          } else if (fallbackMember) {
            nextAccounts = prev.accounts.map((a) =>
              a.ownerMemberId === id ? { ...a, ownerMemberId: fallbackMember.id } : a
            );
            nextTransactions = prev.transactions.map((t) =>
              t.memberId === id ? { ...t, memberId: fallbackMember.id } : t
            );
          }
        } else if (fallbackMember) {
          nextTransactions = prev.transactions.map((t) =>
            t.memberId === id ? { ...t, memberId: fallbackMember.id } : t
          );
        }

        return {
          ...prev,
          members: remainingMembers,
          accounts: nextAccounts,
          transactions: nextTransactions,
          settings: {
            ...prev.settings,
            activeMemberId:
              prev.settings.activeMemberId === id && fallbackMember
                ? fallbackMember.id
                : prev.settings.activeMemberId,
          },
        };
      });

      pushToast({ title: 'Anggota keluarga dihapus', variant: 'warning' });
      return true;
    },
    [state.members, state.accounts, pushToast]
  );

  // Transactions
  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
      setState((prev) => {
        const acc = prev.accounts.find((a) => a.id === tx.accountId);
        const created: Transaction = {
          ...tx,
          memberId: tx.memberId || acc?.ownerMemberId || prev.settings.activeMemberId,
          id: makeId('tx'),
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          transactions: sortTransactionsDesc([created, ...prev.transactions]),
        };
      });
      pushToast({
        title: 'Transaksi dicatat',
        description: tx.description,
        variant: 'success',
      });
    },
    [pushToast]
  );

  // Bulk O(N log N) import avoiding 5,000 individual React commits & 5,000 toast timers (AF-11)
  const addTransactionsBulk = useCallback((items: Omit<Transaction, 'id' | 'createdAt'>[]) => {
    if (items.length === 0) return;
    setState((prev) => {
      const accOwnerMap = new Map(prev.accounts.map((a) => [a.id, a.ownerMemberId]));
      const baseMs = Date.now();
      const createdList: Transaction[] = items.map((tx, idx) => ({
        ...tx,
        memberId: tx.memberId || accOwnerMap.get(tx.accountId) || prev.settings.activeMemberId,
        id: makeId('tx'),
        createdAt: new Date(baseMs + idx).toISOString(),
      }));
      return {
        ...prev,
        transactions: sortTransactionsDesc([...createdList, ...prev.transactions]),
      };
    });
  }, []);

  const updateTransaction = useCallback(
    (id: string, tx: Omit<Transaction, 'id' | 'createdAt'>) => {
      setState((prev) => {
        const existingTx = prev.transactions.find((t) => t.id === id);
        const acc = prev.accounts.find((a) => a.id === tx.accountId);
        const nextTransactions = sortTransactionsDesc(
          prev.transactions.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...tx,
                  memberId: tx.memberId || acc?.ownerMemberId || item.memberId,
                }
              : item
          )
        );

        // Keep linked savings goal currentAmount in sync when editing a goal contribution (AF-12)
        let nextGoals = prev.goals;
        if (existingTx?.goalId) {
          const delta = tx.amount - existingTx.amount;
          if (delta !== 0) {
            nextGoals = prev.goals.map((g) =>
              g.id === existingTx.goalId
                ? { ...g, currentAmount: Math.max(0, g.currentAmount + delta) }
                : g
            );
          }
        }

        return {
          ...prev,
          goals: nextGoals,
          transactions: nextTransactions,
        };
      });
      pushToast({ title: 'Transaksi diperbarui', description: tx.description, variant: 'info' });
    },
    [pushToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      let removed: Transaction | undefined;
      setState((prev) => {
        removed = prev.transactions.find((t) => t.id === id);
        const nextGoals =
          removed?.goalId
            ? prev.goals.map((g) =>
                g.id === removed!.goalId
                  ? { ...g, currentAmount: Math.max(0, g.currentAmount - removed!.amount) }
                  : g
              )
            : prev.goals;

        return {
          ...prev,
          goals: nextGoals,
          transactions: prev.transactions.filter((t) => t.id !== id),
        };
      });
      if (removed) {
        const snapshot = removed;
        pushToast({
          title: 'Transaksi dihapus',
          description: snapshot.description,
          variant: 'warning',
          undoAction: () => {
            setState((prev) => ({
              ...prev,
              goals: snapshot.goalId
                ? prev.goals.map((g) =>
                    g.id === snapshot.goalId
                      ? { ...g, currentAmount: g.currentAmount + snapshot.amount }
                      : g
                  )
                : prev.goals,
              transactions: sortTransactionsDesc([snapshot, ...prev.transactions]),
            }));
          },
        });
      }
    },
    [pushToast]
  );

  // Accounts
  const addAccount = useCallback(
    (acc: Omit<Account, 'id'>) => {
      setState((prev) => {
        const sharedIds = getSharedMemberIds(prev.members);
        const primarySharedId =
          prev.members.find((m) => sharedIds.has(m.id))?.id ?? SHARED_POOL_MEMBER_ID;
        const isShared = Boolean(acc.isShared) || sharedIds.has(acc.ownerMemberId);
        const nextOwnerMemberId = isShared
          ? sharedIds.has(acc.ownerMemberId)
            ? acc.ownerMemberId
            : primarySharedId
          : acc.ownerMemberId;
        return {
          ...prev,
          accounts: [
            ...prev.accounts,
            {
              ...acc,
              ownerMemberId: nextOwnerMemberId,
              isShared: isShared ? true : undefined,
              id: makeId('acc'),
            },
          ],
        };
      });
      pushToast({ title: 'Rekening / dompet ditambahkan', description: acc.name, variant: 'success' });
    },
    [pushToast]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Omit<Account, 'id'>>) => {
      setState((prev) => {
        const sharedIds = getSharedMemberIds(prev.members);
        const primarySharedId =
          prev.members.find((m) => sharedIds.has(m.id))?.id ?? SHARED_POOL_MEMBER_ID;
        const sharedCount = prev.accounts.filter((a) => isSharedAccount(a, sharedIds)).length;

        return {
          ...prev,
          accounts: prev.accounts.map((a) => {
            if (a.id !== id) return a;
            const currentlyShared = isSharedAccount(a, sharedIds);
            const isSoleShared = currentlyShared && sharedCount <= 1;

            let nextOwnerMemberId = patch.ownerMemberId ?? a.ownerMemberId;
            let nextIsShared: boolean | undefined = currentlyShared ? true : undefined;

            if (isSoleShared) {
              // Keep the last Kas Bersama wallet owned by a shared pool member
              nextOwnerMemberId = sharedIds.has(nextOwnerMemberId)
                ? nextOwnerMemberId
                : a.ownerMemberId;
              nextIsShared = true;
            } else if (patch.isShared === true) {
              nextOwnerMemberId = sharedIds.has(nextOwnerMemberId)
                ? nextOwnerMemberId
                : primarySharedId;
              nextIsShared = true;
            } else if (patch.ownerMemberId !== undefined) {
              nextIsShared = sharedIds.has(patch.ownerMemberId) ? true : undefined;
            } else if (patch.isShared === false) {
              nextIsShared = undefined;
            }

            return {
              ...a,
              ...patch,
              ownerMemberId: nextOwnerMemberId,
              isShared: nextIsShared,
            };
          }),
        };
      });
      pushToast({ title: 'Rekening / dompet diperbarui', variant: 'info' });
    },
    [pushToast]
  );

  const deleteAccount = useCallback(
    (id: string, options?: DeleteAccountOptions) => {
      const target = state.accounts.find((a) => a.id === id);
      if (target) {
        const sharedIds = getSharedMemberIds(state.members);
        const sharedCount = state.accounts.filter((a) => isSharedAccount(a, sharedIds)).length;
        if (isSharedAccount(target, sharedIds) && sharedCount <= 1) {
          pushToast({
            title: 'Kas Bersama Keluarga tidak dapat dihapus',
            description: 'Minimal satu dompet Kas Bersama harus tetap tersedia.',
            variant: 'warning',
          });
          return false;
        }
      }

      const used = state.transactions.some((t) => t.accountId === id || t.toAccountId === id);
      if (used && !options?.forceDeleteTransactions) {
        pushToast({
          title: 'Rekening masih memiliki transaksi',
          description: 'Pilih hapus beserta transaksinya atau pindahkan transaksi terlebih dahulu.',
          variant: 'error',
        });
        return false;
      }
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
        transactions: options?.forceDeleteTransactions
          ? prev.transactions.filter((t) => t.accountId !== id && t.toAccountId !== id)
          : prev.transactions,
      }));
      pushToast({ title: 'Rekening / dompet dihapus', variant: 'warning' });
      return true;
    },
    [state.accounts, state.members, state.transactions, pushToast]
  );

  // Budgets
  const upsertBudget = useCallback(
    (budget: Omit<Budget, 'id'> & { id?: string }) => {
      setState((prev) => {
        const existing = prev.budgets.find(
          (b) => b.id === budget.id || b.categoryId === budget.categoryId
        );
        if (existing) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existing.id
                ? { ...b, monthlyLimit: budget.monthlyLimit, alertThreshold: budget.alertThreshold }
                : b
            ),
          };
        }
        return {
          ...prev,
          budgets: [
            ...prev.budgets,
            {
              id: makeId('bdg'),
              categoryId: budget.categoryId,
              monthlyLimit: budget.monthlyLimit,
              alertThreshold: budget.alertThreshold,
            },
          ],
        };
      });
      pushToast({ title: 'Anggaran disimpan', variant: 'success' });
    },
    [pushToast]
  );

  const deleteBudget = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      }));
      pushToast({ title: 'Anggaran dihapus', variant: 'warning' });
    },
    [pushToast]
  );

  // Goals
  const addGoal = useCallback(
    (goal: Omit<SavingsGoal, 'id'>) => {
      setState((prev) => ({
        ...prev,
        goals: [...prev.goals, { ...goal, id: makeId('goal') }],
      }));
      pushToast({ title: 'Target tabungan dibuat', description: goal.name, variant: 'success' });
    },
    [pushToast]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Omit<SavingsGoal, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
      }));
      pushToast({ title: 'Target tabungan diperbarui', variant: 'info' });
    },
    [pushToast]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      pushToast({ title: 'Target tabungan dihapus', variant: 'warning' });
    },
    [pushToast]
  );

  const contributeToGoal = useCallback(
    (goalId: string, amount: number, fromAccountId: string, toAccountId?: string) => {
      setState((prev) => {
        const goal = prev.goals.find((g) => g.id === goalId);
        if (!goal) return prev;
        const acc = prev.accounts.find((a) => a.id === fromAccountId);
        const isTransfer = Boolean(toAccountId && toAccountId !== fromAccountId);
        const tx: Transaction = {
          id: makeId('tx'),
          type: isTransfer ? 'transfer' : 'expense',
          amount,
          date: getTodayYMD(),
          description: `Setoran Target: ${goal.name}`,
          categoryId: 'cat-saving-alloc',
          accountId: fromAccountId,
          toAccountId: isTransfer ? toAccountId : undefined,
          memberId: acc?.ownerMemberId || prev.settings.activeMemberId,
          goalId,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount } : g
          ),
          transactions: sortTransactionsDesc([tx, ...prev.transactions]),
        };
      });
      pushToast({ title: 'Setoran target berhasil dicatat', variant: 'success' });
    },
    [pushToast]
  );

  // Recurring
  const addRecurring = useCallback(
    (item: Omit<RecurringItem, 'id'>) => {
      setState((prev) => ({
        ...prev,
        recurring: [...prev.recurring, { ...item, id: makeId('rec') }],
      }));
      pushToast({ title: 'Jadwal rutin ditambahkan', description: item.title, variant: 'success' });
    },
    [pushToast]
  );

  const updateRecurring = useCallback(
    (id: string, patch: Partial<Omit<RecurringItem, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        recurring: prev.recurring.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
      pushToast({ title: 'Jadwal rutin diperbarui', variant: 'info' });
    },
    [pushToast]
  );

  const deleteRecurring = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        recurring: prev.recurring.filter((r) => r.id !== id),
      }));
      pushToast({ title: 'Jadwal rutin dihapus', variant: 'warning' });
    },
    [pushToast]
  );

  const recordRecurringPayment = useCallback(
    (id: string) => {
      setState((prev) => {
        const item = prev.recurring.find((r) => r.id === id);
        if (!item) return prev;
        const acc = prev.accounts.find((a) => a.id === item.accountId);
        const today = getTodayYMD();
        const tx: Transaction = {
          id: makeId('tx'),
          type: item.type,
          amount: item.amount,
          date: today,
          description: item.title,
          categoryId: item.categoryId,
          accountId: item.accountId,
          memberId: acc?.ownerMemberId || prev.settings.activeMemberId,
          notes: item.autoNote,
          recurringId: item.id,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          transactions: sortTransactionsDesc([tx, ...prev.transactions]),
          recurring: prev.recurring.map((r) =>
            r.id === id
              ? {
                  ...r,
                  lastPaidDate: today,
                  nextDueDate: advanceDueDate(r.nextDueDate, r.frequency),
                }
              : r
          ),
        };
      });
      pushToast({
        title: 'Transaksi rutin dicatat',
        description: 'Tanggal jatuh tempo berikutnya telah diperbarui otomatis.',
        variant: 'success',
      });
    },
    [pushToast]
  );

  // Categories
  const addCategory = useCallback(
    (cat: Omit<Category, 'id'>) => {
      setState((prev) => ({
        ...prev,
        categories: [...prev.categories, { ...cat, id: makeId('cat') }],
      }));
      pushToast({ title: 'Kategori baru dibuat', description: cat.name, variant: 'success' });
    },
    [pushToast]
  );

  // Settings
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, privacyMode: !prev.settings.privacyMode },
    }));
  }, []);

  const importState = useCallback(
    (data: FinanceState) => {
      setState(normalizeFinanceState(data));
      pushToast({ title: 'Data berhasil dipulihkan', variant: 'success' });
    },
    [pushToast]
  );

  const clearAllData = useCallback(() => {
    const base = createEmptyState();
    const palette = ['#3F6F7D', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];

    if (cloudSession.user) {
      const connected = cloudSession.family?.connectedAccounts ?? [];
      const builtMembers: FamilyMember[] =
        connected.length > 0
          ? connected.map((c, idx) => ({
              id: c.memberId,
              name: c.name,
              roleLabel: c.role === 'owner' ? 'Pemilik' : 'Anggota',
              email: c.email,
              avatarUrl: c.avatarUrl ?? undefined,
              color: palette[idx % palette.length],
            }))
          : [
              {
                id: cloudSession.user.memberId,
                name: cloudSession.user.name,
                roleLabel: cloudSession.user.role === 'owner' ? 'Pemilik' : 'Anggota',
                email: cloudSession.user.email,
                avatarUrl: cloudSession.user.avatarUrl ?? undefined,
                color: palette[0],
              },
            ];

      builtMembers.push({
        id: 'mem-shared',
        name: 'Kas Bersama',
        roleLabel: 'Dana Keluarga',
        color: '#059669',
        isSharedPool: true,
      });

      base.members = builtMembers;
      base.settings.activeMemberId = cloudSession.user.memberId;
      base.settings.userName = cloudSession.user.name;
      base.settings.familyName = cloudSession.family?.name || `Keluarga ${cloudSession.user.name}`;
    }

    setState(base);
    pushToast({ title: 'Semua data telah dikosongkan', variant: 'warning' });
  }, [cloudSession.user, cloudSession.family, pushToast]);

  return (
    <FinanceContext.Provider
      value={{
        state,
        cloudSession,
        syncFromCloud,
        logoutCloudSession,
        updateUserAvatar,
        toasts,
        dismissToast,
        pushToast,
        addMember,
        updateMember,
        deleteMember,
        addTransaction,
        addTransactionsBulk,
        updateTransaction,
        deleteTransaction,
        addAccount,
        updateAccount,
        deleteAccount,
        upsertBudget,
        deleteBudget,
        addGoal,
        updateGoal,
        deleteGoal,
        contributeToGoal,
        addRecurring,
        updateRecurring,
        deleteRecurring,
        recordRecurringPayment,
        addCategory,
        updateSettings,
        togglePrivacyMode,
        importState,
        clearAllData,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
