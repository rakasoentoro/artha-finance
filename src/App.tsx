import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import {
  Bell,
  ChartBar,
  ChartPieSlice,
  CloudCheck,
  Eye,
  EyeSlash,
  Fingerprint,
  GearSix,
  List,
  Plus,
  Receipt,
  Repeat,
  Scan,
  SquaresFour,
  Target,
  UserCircle,
  Wallet,
  X,
} from '@phosphor-icons/react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AppLockProvider, useAppLock } from './context/AppLockContext';
import type {
  NavSection,
  NewTransactionModalOptions,
  Transaction,
  TransactionType,
} from './types/finance';
import { daysUntil, formatCurrency, getAccountBalance, getShortFirstName } from './utils/format';
import { OverviewPage } from './pages/OverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AccountsPage } from './pages/AccountsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { GoalsPage } from './pages/GoalsPage';
import { RecurringPage } from './pages/RecurringPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionModal } from './components/TransactionModal';
import { ReceiptScannerModal, type ReceiptPrefill } from './components/ReceiptScannerModal';
import { TransactionReceiptModal } from './components/TransactionReceiptModal';
import { ToastContainer } from './components/ToastContainer';
import { FamilyAuthGate } from './components/FamilyAuthGate';
import { MandatoryPinSetupModal } from './components/MandatoryPinSetupModal';
import { AppLockScreen } from './components/AppLockScreen';
import { UserAvatar } from './components/UserAvatar';
import { ArthaMascot } from './components/mascot/ArthaMascot';
import {
  TransactionSuccessOverlay,
  type TransactionCelebrationPayload,
} from './components/motion/TransactionSuccessOverlay';

interface NavMeta {
  id: NavSection;
  label: string;
  subtitle: string;
  group: 'Utama' | 'Perencanaan' | 'Sistem';
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' | 'fill' }>;
}

const NAV_ITEMS: NavMeta[] = [
  {
    id: 'overview',
    label: 'Ringkasan',
    subtitle: 'Pembukuan keluarga terpadu lintas seluruh sumber dana anggota.',
    group: 'Utama',
    icon: SquaresFour,
  },
  {
    id: 'transactions',
    label: 'Transaksi',
    subtitle: 'Buku besar pemasukan, pengeluaran, dan transfer seluruh anggota keluarga.',
    group: 'Utama',
    icon: Receipt,
  },
  {
    id: 'accounts',
    label: 'Dompet & Rekening',
    subtitle: 'Kelola sumber dana milik masing-masing anggota maupun kas bersama.',
    group: 'Utama',
    icon: Wallet,
  },
  {
    id: 'budgets',
    label: 'Anggaran',
    subtitle: 'Kendalikan pos pengeluaran keluarga dengan batas aman harian.',
    group: 'Utama',
    icon: ChartPieSlice,
  },
  {
    id: 'goals',
    label: 'Target Tabungan',
    subtitle: 'Rencanakan dana darurat dan tujuan finansial keluarga jangka panjang.',
    group: 'Perencanaan',
    icon: Target,
  },
  {
    id: 'recurring',
    label: 'Tagihan Rutin',
    subtitle: 'Jadwal langganan, utilitas rumah, sewa, dan pemasukan berkala.',
    group: 'Perencanaan',
    icon: Repeat,
  },
  {
    id: 'analytics',
    label: 'Analitik',
    subtitle: 'Skor kesehatan finansial, kontribusi anggota, dan tren multi-bulan.',
    group: 'Perencanaan',
    icon: ChartBar,
  },
  {
    id: 'profile',
    label: 'Profil',
    subtitle: 'Identitas akun, foto profil, kode sambung pasangan, dan anggota keluarga.',
    group: 'Sistem',
    icon: UserCircle,
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    subtitle: 'Keamanan PIN/biometrik, tema, mata uang, kategori, dan backup spreadsheet.',
    group: 'Sistem',
    icon: GearSix,
  },
];

function getGreetingID(): string {
  const hr = new Date().getHours();
  if (hr < 11) return 'Selamat pagi';
  if (hr < 15) return 'Selamat siang';
  if (hr < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function ArthaWorkspace() {
  const {
    state,
    cloudSession,
    syncFromCloud,
    togglePrivacyMode,
    updateSettings,
    pushToast,
  } = useFinance();
  const {
    lockHydrated,
    isUserLoggedIn,
    isLocked,
    setupStep,
    hasPin,
    hasBiometric,
    biometricSupported,
    registerBiometric,
  } = useAppLock();
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [txCategoryPreset, setTxCategoryPreset] = useState<string>('all');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('expense');
  const [txModalAccount, setTxModalAccount] = useState<string | undefined>(undefined);
  const [txModalOptions, setTxModalOptions] = useState<NewTransactionModalOptions | undefined>(
    undefined
  );
  const [txPrefill, setTxPrefill] = useState<ReceiptPrefill | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [celebration, setCelebration] = useState<TransactionCelebrationPayload | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passkeyPromoDismissed, setPasskeyPromoDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('artha-passkey-promo-dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [passkeyPromoBusy, setPasskeyPromoBusy] = useState(false);

  const triggerCelebration = useCallback((payload: Omit<TransactionCelebrationPayload, 'id'>) => {
    setCelebration({
      ...payload,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
  }, []);

  const drawerRef = useRef<HTMLDialogElement>(null);

  const activeMember = useMemo(
    () => state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0],
    [state.members, state.settings.activeMemberId]
  );

  // Live net worth for sidebar summary
  const netWorth = useMemo(() => {
    return state.accounts
      .filter((a) => a.includeInNetWorth)
      .reduce((sum, acc) => sum + getAccountBalance(acc, state.transactions), 0);
  }, [state.accounts, state.transactions]);

  // Count bills due within 7 days for nav badge
  const dueSoonCount = useMemo(
    () =>
      state.recurring.filter((r) => r.active && r.type === 'expense' && daysUntil(r.nextDueDate) <= 7)
        .length,
    [state.recurring]
  );

  // Sync mobile drawer native <dialog>
  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    else if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    const onClose = () => setDrawerOpen(false);
    const onBackdropClick = (e: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener('close', onClose);
    dialog.addEventListener('click', onBackdropClick);
    return () => {
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('click', onBackdropClick);
    };
  }, []);

  // Global keyboard shortcut: N -> New transaction
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (txModalOpen || scannerOpen || celebration || drawerOpen || isLocked || setupStep !== 'idle') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingTx(null);
        setTxModalType('expense');
        setTxModalAccount(undefined);
        setTxModalOptions(undefined);
        setTxPrefill(null);
        setTxModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [txModalOpen, scannerOpen, celebration, drawerOpen, isLocked, setupStep]);

  const handleNavigate = (section: NavSection, filterCategoryId?: string) => {
    setTxCategoryPreset(filterCategoryId ?? 'all');
    setActiveNav(section);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openNewTx = (
    type: TransactionType = 'expense',
    accountId?: string,
    prefill?: ReceiptPrefill,
    options?: NewTransactionModalOptions
  ) => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalAccount(accountId);
    setTxModalOptions(options);
    setTxPrefill(prefill ?? null);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxModalAccount(tx.accountId);
    setTxModalOptions(undefined);
    setTxPrefill(null);
    setTxModalOpen(true);
  };

  const currentMeta = NAV_ITEMS.find((i) => i.id === activeNav) ?? NAV_ITEMS[0];
  const groups: ('Utama' | 'Perencanaan' | 'Sistem')[] = ['Utama', 'Perencanaan', 'Sistem'];

  useEffect(() => {
    if (cloudSession.checking || (cloudSession.cloudSyncAvailable && !cloudSession.authorized)) {
      document.title = 'Artha — Keuangan Pribadi & Keluarga';
      return;
    }
    if (isLocked) {
      document.title = 'Terkunci — Artha';
      return;
    }
    document.title =
      activeNav === 'overview'
        ? 'Artha — Keuangan Pribadi & Keluarga'
        : `${currentMeta.label} — Artha`;
  }, [
    activeNav,
    currentMeta.label,
    cloudSession.checking,
    cloudSession.cloudSyncAvailable,
    cloudSession.authorized,
    isLocked,
  ]);

  const renderSidebarNav = () => (
    <>
      <div className="brand-lockup">
        <ArthaMascot mood="idle" size={40} decorative interactive />
        <div style={{ minWidth: 0 }}>
          <div className="brand-name">Artha</div>
          <div
            className="brand-tagline"
            style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {state.settings.familyName}
          </div>
        </div>
      </div>

      <nav aria-label="Navigasi utama">
        {groups.map((grp) => (
          <div key={grp} style={{ marginBottom: 'var(--space-2)' }}>
            <div className="nav-section-label">{grp}</div>
            <ul className="nav-list">
              {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="nav-item"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNavigate(item.id)}
                    >
                      <Icon size={19} weight={active ? 'fill' : 'duotone'} aria-hidden="true" />
                      <span>{item.label}</span>
                      {item.id === 'recurring' && dueSoonCount > 0 && (
                        <span className="nav-badge" aria-label={`${dueSoonCount} tagihan segera jatuh tempo`}>
                          {dueSoonCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        {/* Active Recorder Selector */}
        <div className="sidebar-networth-pill" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <label
              htmlFor="active-member-select"
              className="sidebar-networth-label"
              style={{ margin: 0 }}
            >
              Pencatat Aktif
            </label>
            {cloudSession.cloudSyncAvailable && (
              <span
                className="badge badge-emerald"
                style={{ padding: '1px 6px', fontSize: '0.65rem' }}
                title="Tersinkronisasi otomatis antar anggota keluarga"
              >
                <CloudCheck size={11} weight="fill" aria-hidden="true" />
                {cloudSession.status === 'syncing' ? 'Sync...' : 'Cloud'}
              </span>
            )}
          </div>
          <select
            id="active-member-select"
            className="select"
            style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.8rem', fontWeight: 600 }}
            value={activeMember?.id ?? ''}
            onChange={(e) => {
              const picked = state.members.find((m) => m.id === e.target.value);
              if (picked) {
                updateSettings({ activeMemberId: picked.id, userName: picked.name });
              }
            }}
          >
            {state.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.roleLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="sidebar-networth-pill">
          <div className="sidebar-networth-label">Kekayaan Keluarga</div>
          <div className="sidebar-networth-value">
            {formatCurrency(netWorth, state.settings.currency, state.settings.privacyMode)}
          </div>
        </div>
        <div className="shortcut-hint">
          <span>Catat cepat</span>
          <kbd>N</kbd>
        </div>
      </div>
    </>
  );

  const drawerDialogProps = { closedby: 'any' } as Record<string, string>;

  if (cloudSession.checking || (isUserLoggedIn && !lockHydrated)) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 'var(--space-6)',
        }}
      >
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Memverifikasi akses keluarga...
        </div>
      </div>
    );
  }

  if (cloudSession.cloudSyncAvailable && !cloudSession.authorized) {
    return (
      <FamilyAuthGate
        hasUsers={cloudSession.hasUsers}
        hasPasskeys={cloudSession.hasPasskeys}
        googleClientId={cloudSession.googleClientId}
        offlineLocked={Boolean(cloudSession.offlineLocked)}
        onAuthenticated={syncFromCloud}
      />
    );
  }

  const showPasskeyBanner =
    cloudSession.cloudSyncAvailable &&
    cloudSession.authorized &&
    hasPin &&
    !hasBiometric &&
    biometricSupported &&
    !isLocked &&
    setupStep === 'idle' &&
    !passkeyPromoDismissed;

  const handleQuickEnablePasskey = async () => {
    if (!hasPin) return;
    setPasskeyPromoBusy(true);
    try {
      const res = await registerBiometric();
      if (!res.ok) {
        if (!res.cancelled) {
          pushToast({ title: 'Belum berhasil mengaktifkan Sidik Jari', description: res.error, variant: 'error' });
        }
        return;
      }
      setPasskeyPromoDismissed(true);
      pushToast({
        title: 'Sidik Jari / Face ID aktif!',
        description: 'Lain kali Anda cukup 1 sentuhan jari untuk membuka kunci.',
        variant: 'success',
      });
    } finally {
      setPasskeyPromoBusy(false);
    }
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Menu samping">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Native Navigation Drawer */}
      <dialog
        ref={drawerRef}
        className="mobile-drawer"
        aria-label="Menu navigasi"
        {...drawerDialogProps}
      >
        <div className="mobile-drawer-inner">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              autoFocus
            >
              <X size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>
          {renderSidebarNav()}
        </div>
      </dialog>

      {/* Main Content Workspace */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
            >
              <List size={20} weight="bold" aria-hidden="true" />
            </button>
            <div className="page-title-group">
              <h1 className="page-title">
                {activeNav === 'overview' ? 'Artha' : currentMeta.label}
              </h1>
              <p className="page-subtitle hide-sm">
                {activeNav === 'overview'
                  ? `${getGreetingID()}, ${getShortFirstName(cloudSession.user?.name ?? activeMember?.name)}`
                  : currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              style={{ position: 'relative' }}
              onClick={() => handleNavigate('recurring')}
              aria-label={`Notifikasi tagihan: ${dueSoonCount} segera jatuh tempo`}
              title="Tagihan jatuh tempo ≤ 7 hari"
            >
              <Bell size={18} weight="duotone" aria-hidden="true" />
              {dueSoonCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 8,
                    height: 8,
                    borderRadius: 99,
                    background: 'var(--accent-gold)',
                    border: '1.5px solid var(--bg-surface)',
                  }}
                />
              )}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={togglePrivacyMode}
              aria-pressed={state.settings.privacyMode}
              aria-label={state.settings.privacyMode ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'}
              title={state.settings.privacyMode ? 'Tampilkan nominal' : 'Mode privasi (samarkan saldo)'}
            >
              {state.settings.privacyMode ? (
                <EyeSlash size={18} weight="duotone" aria-hidden="true" />
              ) : (
                <Eye size={18} weight="duotone" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              id="global-add-tx-btn"
              className="btn btn-primary"
              onClick={() => openNewTx('expense')}
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span className="hide-sm">Catat Transaksi</span>
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="content-container">
          {showPasskeyBanner && (
            <div
              className="card"
              style={{
                padding: '14px 18px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 200, flex: '1 1 260px' }}>
                <div
                  className="kpi-icon-box"
                  style={{ background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }}
                >
                  <Fingerprint size={20} weight="duotone" aria-hidden="true" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    Aktifkan Masuk 1 Sentuhan (Sidik Jari / Face ID)
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Buka Artha lebih cepat di perangkat ini tanpa mengetik password lagi.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-emerald btn-sm"
                  disabled={passkeyPromoBusy}
                  onClick={() => void handleQuickEnablePasskey()}
                >
                  {passkeyPromoBusy ? 'Mendaftarkan...' : 'Aktifkan Sekarang'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setPasskeyPromoDismissed(true);
                    try {
                      sessionStorage.setItem('artha-passkey-promo-dismissed', '1');
                    } catch {
                      // Ignore
                    }
                  }}
                >
                  Nanti
                </button>
              </div>
            </div>
          )}
          {activeNav === 'overview' && (
            <OverviewPage
              onNavigate={handleNavigate}
              onEditTransaction={openEditTx}
              onViewReceipt={setReceiptTx}
              onNewTransaction={(t, accId, opts) => openNewTx(t, accId, undefined, opts)}
              onOpenScanner={() => setScannerOpen(true)}
            />
          )}
          {activeNav === 'transactions' && (
            <TransactionsPage
              key={txCategoryPreset}
              initialCategoryFilter={txCategoryPreset}
              onEditTransaction={openEditTx}
              onViewReceipt={setReceiptTx}
              onNewTransaction={() => openNewTx('expense')}
            />
          )}
          {activeNav === 'accounts' && (
            <AccountsPage onQuickTransfer={(accId) => openNewTx('transfer', accId)} />
          )}
          {activeNav === 'budgets' && <BudgetsPage />}
          {activeNav === 'goals' && <GoalsPage />}
          {activeNav === 'recurring' && <RecurringPage />}
          {activeNav === 'analytics' && <AnalyticsPage />}
          {activeNav === 'profile' && <ProfilePage onNavigate={handleNavigate} />}
          {activeNav === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Floating Soft Pill Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Navigasi bawah mobile">
        <button
          type="button"
          className="bottom-nav-btn"
          aria-current={activeNav === 'overview' ? 'page' : undefined}
          onClick={() => handleNavigate('overview')}
        >
          <SquaresFour size={21} weight={activeNav === 'overview' ? 'fill' : 'regular'} aria-hidden="true" />
          <span>Beranda</span>
        </button>
        <button
          type="button"
          className="bottom-nav-btn"
          aria-current={activeNav === 'transactions' ? 'page' : undefined}
          onClick={() => handleNavigate('transactions')}
        >
          <Receipt size={21} weight={activeNav === 'transactions' ? 'fill' : 'regular'} aria-hidden="true" />
          <span>Transaksi</span>
        </button>
        <div className="bottom-nav-scan-slot">
          <motion.button
            type="button"
            className="bottom-nav-scan-btn"
            aria-label="Scan Nota"
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 520, damping: 28 }}
            onClick={() => setScannerOpen(true)}
          >
            <Scan size={24} weight="bold" aria-hidden="true" />
          </motion.button>
          <span className="bottom-nav-scan-label" aria-hidden="true">Scan</span>
        </div>
        <button
          type="button"
          className="bottom-nav-btn"
          aria-current={activeNav === 'accounts' ? 'page' : undefined}
          onClick={() => handleNavigate('accounts')}
        >
          <Wallet size={21} weight={activeNav === 'accounts' ? 'fill' : 'regular'} aria-hidden="true" />
          <span>Rekening</span>
        </button>
        <button
          type="button"
          className="bottom-nav-btn"
          aria-current={activeNav === 'profile' ? 'page' : undefined}
          onClick={() => handleNavigate('profile')}
        >
          <UserAvatar
            name={cloudSession.user?.name ?? activeMember?.name ?? 'User'}
            avatarUrl={cloudSession.user?.avatarUrl ?? activeMember?.avatarUrl}
            color={activeMember?.color ?? '#2F6673'}
            size={21}
          />
          <span>Profil</span>
        </button>
      </nav>

      {/* Global Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
          setTxModalOptions(undefined);
          setTxPrefill(null);
        }}
        editing={editingTx}
        defaultType={txModalType}
        defaultAccountId={txModalAccount}
        defaultToAccountId={txModalOptions?.toAccountId}
        lockToAccount={txModalOptions?.lockToAccount}
        sourceAccountsFilter={txModalOptions?.sourceAccountsFilter}
        defaultDescription={txModalOptions?.defaultDescription}
        prefill={txPrefill}
        onOpenScanner={() => {
          setTxModalOpen(false);
          setScannerOpen(true);
        }}
        onTransactionSaved={triggerCelebration}
      />

      {/* Receipt Scanner Modal (Camera / Gallery) */}
      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onApply={(prefill) => {
          openNewTx(prefill.type ?? 'expense', undefined, prefill);
        }}
        onTransactionSaved={triggerCelebration}
      />

      {/* Transaction Receipt Modal (Warm Stone — Pin 1 Screen 3) */}
      <TransactionReceiptModal
        transaction={receiptTx}
        onClose={() => setReceiptTx(null)}
        onEdit={openEditTx}
      />

      {/* Full-screen Dual Celebration Motion Overlay (Income vs Expense) */}
      <TransactionSuccessOverlay
        payload={celebration}
        onDismiss={() => setCelebration(null)}
      />

      {/* Mandatory 6-digit PIN setup & optional biometric enrollment */}
      <MandatoryPinSetupModal />

      {/* Full-screen persistent Auto-Lock overlay */}
      <AppLockScreen />

      {/* Accessible Toasts */}
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <FinanceProvider>
        <AppLockProvider>
          <ArthaWorkspace />
        </AppLockProvider>
      </FinanceProvider>
    </MotionConfig>
  );
}
