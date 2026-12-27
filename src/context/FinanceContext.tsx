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

const STORAGE_KEY = 'artha-finance-family-v3';
const THEME_KEY = 'artha-color-scheme';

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

export function normalizeFinanceState(raw: Partial<FinanceState>): FinanceState {
  const fallback = createSeedState();
  const members: FamilyMember[] =
    Array.isArray(raw.members) && raw.members.length > 0 ? raw.members : DEFAULT_MEMBERS;
  const fallbackMemberId = members[0]?.id ?? 'mem-raka';

  const accounts: Account[] = Array.isArray(raw.accounts)
    ? raw.accounts.map((acc) => ({
        ...acc,
        ownerMemberId: acc.ownerMemberId || fallbackMemberId,
      }))
    : fallback.accounts;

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
    familyName: raw.settings?.familyName || 'Keluarga Raka',
    activeMemberId: raw.settings?.activeMemberId || fallbackMemberId,
  };

  return {
    members,
    accounts,
    categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : fallback.categories,
    transactions,
    budgets: Array.isArray(raw.budgets) ? raw.budgets : fallback.budgets,
    goals: Array.isArray(raw.goals) ? raw.goals : fallback.goals,
    recurring: Array.isArray(raw.recurring) ? raw.recurring : fallback.recurring,
    settings,
  };
}

function loadInitialState(): FinanceState {
  try {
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

interface FinanceContextValue {
  state: FinanceState;
  cloudSession: CloudSessionInfo;
  syncFromCloud: () => Promise<void>;
  logoutCloudSession: () => Promise<void>;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Family Members
  addMember: (member: Omit<FamilyMember, 'id'>) => void;
  updateMember: (id: string, patch: Partial<Omit<FamilyMember, 'id'>>) => void;
  deleteMember: (id: string) => boolean;

  // Transactions
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  updateTransaction: (id: string, tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  deleteTransaction: (id: string) => void;

  // Accounts
  addAccount: (acc: Omit<Account, 'id'>) => void;
  updateAccount: (id: string, acc: Partial<Omit<Account, 'id'>>) => void;
  deleteAccount: (id: string) => boolean;

  // Budgets
  upsertBudget: (budget: Omit<Budget, 'id'> & { id?: string }) => void;
  deleteBudget: (id: string) => void;

  // Goals
  addGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  updateGoal: (id: string, goal: Partial<Omit<SavingsGoal, 'id'>>) => void;
  deleteGoal: (id: string) => void;
  contributeToGoal: (goalId: string, amount: number, fromAccountId: string) => void;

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
  resetToDemo: () => void;
  clearAllData: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FinanceState>(loadInitialState);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cloudSession, setCloudSession] = useState<CloudSessionInfo>({
    checking: true,
    cloudSyncAvailable: false,
    pinConfigured: false,
    hasUsers: false,
    hasPasskeys: false,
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
  const skipNextUploadRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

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

  // Persist locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Upload to Cloudflare D1 when cloud sync is active
  const uploadStateToCloud = useCallback(async (nextState: FinanceState) => {
    setCloudSession((prev) => ({ ...prev, status: 'syncing' }));
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: nextState }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { updatedAt?: string; updatedBy?: string };
      setCloudSession((prev) => ({
        ...prev,
        status: 'synced',
        lastSyncedAt: data.updatedAt ?? new Date().toISOString(),
        lastUpdatedBy: data.updatedBy ?? prev.lastUpdatedBy,
      }));
    } catch {
      setCloudSession((prev) => ({ ...prev, status: 'error' }));
    }
  }, []);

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
        setCloudSession((prev) => ({ ...prev, checking: false, cloudSyncAvailable: false, status: 'local' }));
        return;
      }

      const me = (await meRes.json()) as {
        cloudSyncAvailable: boolean;
        pinConfigured: boolean;
        hasUsers?: boolean;
        hasPasskeys: boolean;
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
          pinConfigured: false,
          hasUsers: false,
          hasPasskeys: false,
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
        setCloudSession({
          checking: false,
          cloudSyncAvailable: true,
          pinConfigured: me.pinConfigured,
          hasUsers: Boolean(me.hasUsers),
          hasPasskeys: me.hasPasskeys,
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

      setCloudSession((prev) => ({
        ...prev,
        checking: false,
        cloudSyncAvailable: true,
        pinConfigured: me.pinConfigured,
        hasUsers: Boolean(me.hasUsers),
        hasPasskeys: me.hasPasskeys,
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
        updatedAt: string | null;
        updatedBy: string | null;
      };

      cloudReadyRef.current = true;

      if (payload.initialized && payload.state) {
        const normalized = normalizeFinanceState(payload.state);
        let addedMember = false;
        if (me.user) {
          const emailLower = me.user.email.toLowerCase();
          let matched = normalized.members.find(
            (m) => m.id === me.user!.memberId || (m.email && m.email.toLowerCase() === emailLower)
          );
          if (!matched) {
            const palette = ['#2563EB', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];
            matched = {
              id: me.user.memberId,
              name: me.user.name,
              roleLabel: me.user.role === 'owner' ? 'Pemilik' : 'Anggota',
              email: me.user.email,
              color: palette[normalized.members.length % palette.length],
            };
            normalized.members = [...normalized.members, matched];
            addedMember = true;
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
        skipNextUploadRef.current = !addedMember;
        setState(normalized);
        setCloudSession({
          checking: false,
          cloudSyncAvailable: true,
          pinConfigured: me.pinConfigured,
          hasUsers: Boolean(me.hasUsers),
          hasPasskeys: me.hasPasskeys,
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
        // Brand-new family ledger: initialize cleanly with the logged-in user instead of leaking local cache
        const freshState = me.user
          ? (() => {
              const base = createEmptyState();
              base.members = [
                {
                  id: me.user.memberId,
                  name: me.user.name,
                  roleLabel: me.user.role === 'owner' ? 'Pemilik' : 'Anggota',
                  email: me.user.email,
                  color: '#2563EB',
                },
                {
                  id: 'mem-shared',
                  name: 'Kas Bersama',
                  roleLabel: 'Rekening Gabungan',
                  color: '#059669',
                  isSharedPool: true,
                },
              ];
              base.settings.activeMemberId = me.user.memberId;
              base.settings.userName = me.user.name;
              base.settings.familyName = me.family?.name || `Keluarga ${me.user.name}`;
              return base;
            })()
          : null;

        if (freshState) {
          skipNextUploadRef.current = true;
          setState(freshState);
          void uploadStateToCloud(freshState);
        } else {
          setState((current) => {
            void uploadStateToCloud(current);
            return current;
          });
        }
      }
    } catch {
      setCloudSession((prev) => ({ ...prev, checking: false, cloudSyncAvailable: false, status: 'local' }));
    }
  }, [uploadStateToCloud]);

  const logoutCloudSession = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    cloudReadyRef.current = false;
    await syncFromCloud();
  }, [syncFromCloud]);

  useEffect(() => {
    void syncFromCloud();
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
    (id: string) => {
      if (state.members.length <= 1) {
        pushToast({
          title: 'Tidak dapat menghapus',
          description: 'Minimal harus ada satu anggota keluarga aktif.',
          variant: 'error',
        });
        return false;
      }
      const ownsAccount = state.accounts.some((a) => a.ownerMemberId === id);
      if (ownsAccount) {
        pushToast({
          title: 'Anggota masih memiliki dompet',
          description: 'Pindahkan kepemilikan dompet terkait terlebih dahulu sebelum menghapus anggota.',
          variant: 'error',
        });
        return false;
      }
      setState((prev) => {
        const remaining = prev.members.filter((m) => m.id !== id);
        return {
          ...prev,
          members: remaining,
          settings: {
            ...prev.settings,
            activeMemberId:
              prev.settings.activeMemberId === id ? remaining[0].id : prev.settings.activeMemberId,
          },
        };
      });
      pushToast({ title: 'Anggota keluarga dihapus', variant: 'warning' });
      return true;
    },
    [state.members.length, state.accounts, pushToast]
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
          transactions: [created, ...prev.transactions].sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          ),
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

  const updateTransaction = useCallback(
    (id: string, tx: Omit<Transaction, 'id' | 'createdAt'>) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions
          .map((item) => (item.id === id ? { ...item, ...tx } : item))
          .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      }));
      pushToast({ title: 'Transaksi diperbarui', description: tx.description, variant: 'info' });
    },
    [pushToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      let removed: Transaction | undefined;
      setState((prev) => {
        removed = prev.transactions.find((t) => t.id === id);
        return {
          ...prev,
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
              transactions: [snapshot, ...prev.transactions].sort((a, b) =>
                b.date.localeCompare(a.date)
              ),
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
      setState((prev) => ({
        ...prev,
        accounts: [...prev.accounts, { ...acc, id: makeId('acc') }],
      }));
      pushToast({ title: 'Dompet ditambahkan', description: acc.name, variant: 'success' });
    },
    [pushToast]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Omit<Account, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
      pushToast({ title: 'Dompet diperbarui', variant: 'info' });
    },
    [pushToast]
  );

  const deleteAccount = useCallback(
    (id: string) => {
      if (state.accounts.length <= 1) {
        pushToast({
          title: 'Tidak dapat menghapus',
          description: 'Minimal harus ada satu dompet aktif.',
          variant: 'error',
        });
        return false;
      }
      const used = state.transactions.some((t) => t.accountId === id || t.toAccountId === id);
      if (used) {
        pushToast({
          title: 'Dompet masih memiliki transaksi',
          description: 'Hapus atau pindahkan transaksi terkait sebelum menghapus dompet.',
          variant: 'error',
        });
        return false;
      }
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      pushToast({ title: 'Dompet dihapus', variant: 'warning' });
      return true;
    },
    [state.accounts.length, state.transactions, pushToast]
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
    (goalId: string, amount: number, fromAccountId: string) => {
      setState((prev) => {
        const goal = prev.goals.find((g) => g.id === goalId);
        if (!goal) return prev;
        const acc = prev.accounts.find((a) => a.id === fromAccountId);
        const tx: Transaction = {
          id: makeId('tx'),
          type: 'expense',
          amount,
          date: getTodayYMD(),
          description: `Setoran Target: ${goal.name}`,
          categoryId: 'cat-saving-alloc',
          accountId: fromAccountId,
          memberId: acc?.ownerMemberId || prev.settings.activeMemberId,
          goalId,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount } : g
          ),
          transactions: [tx, ...prev.transactions],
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
          transactions: [tx, ...prev.transactions],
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

  const resetToDemo = useCallback(() => {
    setState(createSeedState());
    pushToast({ title: 'Data demo keluarga dipulihkan', variant: 'info' });
  }, [pushToast]);

  const clearAllData = useCallback(() => {
    setState(createEmptyState());
    pushToast({ title: 'Semua data telah dikosongkan', variant: 'warning' });
  }, [pushToast]);

  return (
    <FinanceContext.Provider
      value={{
        state,
        cloudSession,
        syncFromCloud,
        logoutCloudSession,
        toasts,
        dismissToast,
        pushToast,
        addMember,
        updateMember,
        deleteMember,
        addTransaction,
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
        resetToDemo,
        clearAllData,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
