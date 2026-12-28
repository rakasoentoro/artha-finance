export type TransactionType = 'income' | 'expense' | 'transfer';

export type AccountType = 'cash' | 'bank' | 'ewallet' | 'investment' | 'credit';

export type RecurrenceFrequency = 'weekly' | 'monthly' | 'yearly';

export type CurrencyCode = 'IDR' | 'USD' | 'SGD' | 'EUR';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

export type PeriodFilter = 'this_month' | '3_months' | '6_months' | 'this_year' | 'all';

export type NavSection =
  | 'overview'
  | 'transactions'
  | 'accounts'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'analytics'
  | 'profile'
  | 'settings';

export interface FamilyMember {
  id: string;
  name: string;
  roleLabel: string;
  email?: string;
  avatarUrl?: string;
  color: string;
  isSharedPool?: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  /** Family member who owns this funding source (or shared family pool) */
  ownerMemberId: string;
  /** Starting/opening balance before recorded transactions, or direct adjusted offset */
  initialBalance: number;
  /** Optional credit limit when type === 'credit' */
  creditLimit?: number;
  /** Full account or e-wallet number (maskable in UI) */
  accountNumber?: string;
  lastFour?: string;
  /** Official brand key from brandCatalog (bca, bri, seabank, gopay, etc.) */
  brandKey?: string;
  /** Hide account number by default */
  hideNumberByDefault?: boolean;
  color: string;
  includeInNetWorth: boolean;
  /** Marks this wallet/account as part of the family's shared pool ("Kas Bersama") */
  isShared?: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  merchant?: string;
  categoryId: string;
  accountId: string;
  /** Family member who earned, spent, or owns the funding source for this entry */
  memberId?: string;
  /** Destination account when type === 'transfer' */
  toAccountId?: string;
  notes?: string;
  tags?: string[];
  recurringId?: string;
  goalId?: string;
  receiptNote?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  monthlyLimit: number;
  alertThreshold: number; // e.g. 0.8 (80%)
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string; // YYYY-MM-DD
  icon: string;
  color: string;
  notes?: string;
}

export interface RecurringItem {
  id: string;
  title: string;
  type: 'income' | 'expense';
  amount: number;
  categoryId: string;
  accountId: string;
  frequency: RecurrenceFrequency;
  nextDueDate: string; // YYYY-MM-DD
  active: boolean;
  autoNote?: string;
  lastPaidDate?: string;
  brandKey?: string;
}

export interface AppSettings {
  currency: CurrencyCode;
  colorScheme: ColorSchemePreference;
  privacyMode: boolean;
  userName: string;
  familyName: string;
  activeMemberId: string;
  monthlyIncomeTarget: number;
  spreadsheetUrl?: string;
}

export interface FinanceState {
  members: FamilyMember[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurring: RecurringItem[];
  settings: AppSettings;
}

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface PasskeyInfo {
  id: string;
  memberId: string;
  memberName: string;
  deviceName: string;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  registeredAt: number;
  lastUsedAt: number | null;
}

export interface AuthUserInfo {
  id: string;
  email: string;
  name: string;
  memberId: string;
  role: 'owner' | 'member';
  avatarUrl?: string | null;
  hasPin?: boolean;
}

export interface ConnectedAccountInfo {
  id: string;
  email: string;
  name: string;
  memberId: string;
  role: 'owner' | 'member';
  avatarUrl?: string | null;
  createdAt: string;
}

export interface FamilyLinkInfo {
  id: string;
  name: string;
  inviteCode: string;
  connectedAccounts: ConnectedAccountInfo[];
}

export interface CloudSessionInfo {
  checking: boolean;
  cloudSyncAvailable: boolean;
  offlineLocked?: boolean;
  pinConfigured: boolean;
  hasUsers: boolean;
  hasPasskeys: boolean;
  googleClientId: string | null;
  authenticated: boolean;
  authorized: boolean;
  memberId: string | null;
  memberName: string | null;
  user: AuthUserInfo | null;
  family: FamilyLinkInfo | null;
  passkeys: PasskeyInfo[];
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  lastUpdatedBy: string | null;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
  undoAction?: () => void;
}

export interface NewTransactionModalOptions {
  toAccountId?: string;
  lockToAccount?: boolean;
  sourceAccountsFilter?: 'all' | 'personal';
  defaultDescription?: string;
}
