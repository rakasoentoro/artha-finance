import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  ColorSchemePreference,
  FinanceState,
  RecurringItem,
  SavingsGoal,
  ToastMessage,
  Transaction,
} from '../types/finance';
import { createEmptyState, createSeedState } from '../data/seedData';
import { advanceDueDate, getTodayYMD } from '../utils/format';

const STORAGE_KEY = 'artha-finance-state-v2';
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

function loadInitialState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FinanceState;
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.transactions)) {
        return parsed;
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
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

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

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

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

  // Transactions
  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
      const created: Transaction = {
        ...tx,
        id: makeId('tx'),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions].sort((a, b) =>
          b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
        ),
      }));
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
        const tx: Transaction = {
          id: makeId('tx'),
          type: 'expense',
          amount,
          date: getTodayYMD(),
          description: `Setoran Target: ${goal.name}`,
          categoryId: 'cat-saving-alloc',
          accountId: fromAccountId,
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
        const today = getTodayYMD();
        const tx: Transaction = {
          id: makeId('tx'),
          type: item.type,
          amount: item.amount,
          date: today,
          description: item.title,
          categoryId: item.categoryId,
          accountId: item.accountId,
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
      setState(data);
      pushToast({ title: 'Data berhasil dipulihkan', variant: 'success' });
    },
    [pushToast]
  );

  const resetToDemo = useCallback(() => {
    setState(createSeedState());
    pushToast({ title: 'Data demo dipulihkan', variant: 'info' });
  }, [pushToast]);

  const clearAllData = useCallback(() => {
    setState(createEmptyState());
    pushToast({ title: 'Semua data telah dikosongkan', variant: 'warning' });
  }, [pushToast]);

  return (
    <FinanceContext.Provider
      value={{
        state,
        toasts,
        dismissToast,
        pushToast,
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
