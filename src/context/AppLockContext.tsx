import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFinance } from './FinanceContext';
import {
  changeLocalPin,
  clearPersistedLockState,
  clearUserLockRecord,
  deleteLocalBiometric,
  getUserLockRecord,
  isAwayTimeoutExceeded,
  isValidSixDigitPin,
  isWeakSixDigitPin,
  isWebAuthnSecureContext,
  listLocalBiometrics,
  LOCK_RECORDS_STORAGE_KEY,
  LOCK_STATE_STORAGE_KEY,
  readPersistedLockState,
  registerLocalBiometric,
  saveLocalPinHash,
  verifyLocalBiometric,
  verifyLocalPin,
  writePersistedLockState,
  type LocalBiometricCredential,
} from '../utils/appLock';
import { detectPasskeySupport, reauthWithPasskey, registerDevicePasskey } from '../utils/passkey';

export type LockSetupStep = 'idle' | 'create_pin' | 'optional_biometric';

export interface BiometricEntry {
  id: string;
  deviceName: string;
  memberName: string;
  registeredAt: number;
  lastUsedAt: number | null;
}

export type ActionResult = { ok: true } | { ok: false; cancelled?: boolean; error: string };

interface AppLockContextValue {
  lockHydrated: boolean;
  isUserLoggedIn: boolean;
  isLocked: boolean;
  setupStep: LockSetupStep;
  hasPin: boolean;
  hasBiometric: boolean;
  biometricSupported: boolean;
  biometrics: BiometricEntry[];
  setupMandatoryPin: (pin: string) => Promise<ActionResult>;
  completeSetupFlow: () => void;
  openPinSetup: () => void;
  changeUserPin: (currentPin: string, newPin: string) => Promise<ActionResult>;
  registerBiometric: () => Promise<ActionResult>;
  removeBiometric: (id: string) => Promise<ActionResult>;
  unlockWithPin: (pin: string) => Promise<ActionResult>;
  unlockWithBiometric: () => Promise<ActionResult>;
  logoutFromLock: () => Promise<void>;
}

const LOCAL_MAX_FAILED_ATTEMPTS = 5;
const LOCAL_COOLDOWN_MS = 30 * 1000;

const AppLockContext = createContext<AppLockContextValue | null>(null);

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const {
    state,
    cloudSession,
    syncFromCloud,
    logoutCloudSession,
    clearAllData,
  } = useFinance();

  const isUserLoggedIn =
    !cloudSession.checking && (!cloudSession.cloudSyncAvailable || cloudSession.authorized);

  const lockUserKey = cloudSession.cloudSyncAvailable
    ? (cloudSession.user?.id ?? cloudSession.memberId ?? 'cloud-default')
    : 'local-device';

  const currentMemberId = cloudSession.user?.memberId ?? cloudSession.memberId;

  const activeMember = useMemo(
    () => state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0],
    [state.members, state.settings.activeMemberId]
  );

  const displayName = cloudSession.user?.name ?? activeMember?.name ?? 'Pengguna Artha';

  const [lockHydrated, setLockHydrated] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [setupStep, setSetupStep] = useState<LockSetupStep>('idle');
  const [localPinConfigured, setLocalPinConfigured] = useState(false);
  const [localBiometrics, setLocalBiometrics] = useState<LocalBiometricCredential[]>([]);
  const [biometricSupported, setBiometricSupported] = useState(false);

  const localFailCountRef = useRef(0);
  const localCooldownUntilRef = useRef(0);

  // Detect WebAuthn platform biometric support on client only
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    if (!isWebAuthnSecureContext()) {
      setBiometricSupported(false);
      return;
    }
    void detectPasskeySupport().then((res) => {
      if (active) {
        setBiometricSupported(res.supported && isWebAuthnSecureContext());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const ownCloudPasskeys = useMemo(
    () =>
      currentMemberId
        ? cloudSession.passkeys.filter((pk) => pk.memberId === currentMemberId)
        : [],
    [cloudSession.passkeys, currentMemberId]
  );

  const hasPin = cloudSession.cloudSyncAvailable
    ? Boolean(cloudSession.user?.hasPin)
    : localPinConfigured;

  const biometrics: BiometricEntry[] = useMemo(() => {
    if (!hasPin) return [];
    if (cloudSession.cloudSyncAvailable) {
      return ownCloudPasskeys.map((pk) => ({
        id: pk.id,
        deviceName: pk.deviceName,
        memberName: pk.memberName,
        registeredAt: pk.registeredAt,
        lastUsedAt: pk.lastUsedAt,
      }));
    }
    return localBiometrics.map((b) => ({
      id: b.id,
      deviceName: b.deviceName,
      memberName: displayName,
      registeredAt: b.registeredAt,
      lastUsedAt: b.lastUsedAt,
    }));
  }, [hasPin, cloudSession.cloudSyncAvailable, ownCloudPasskeys, localBiometrics, displayName]);

  const hasBiometric = hasPin && biometrics.length > 0;

  const refreshLocalRecord = useCallback((key: string) => {
    const rec = getUserLockRecord(key);
    setLocalPinConfigured(Boolean(rec && rec.pinHash && rec.pinSalt));
    setLocalBiometrics(rec ? rec.localBiometrics : []);
    return rec;
  }, []);

  // Hydrate persisted lock state & enforce mandatory PIN setup on client mount / user change
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (cloudSession.checking) {
      setLockHydrated(false);
      return;
    }

    if (!isUserLoggedIn) {
      setIsLocked(false);
      setSetupStep('idle');
      setLockHydrated(true);
      return;
    }

    const rec = refreshLocalRecord(lockUserKey);
    const effectiveHasPin = cloudSession.cloudSyncAvailable
      ? Boolean(cloudSession.user?.hasPin)
      : Boolean(rec && rec.pinHash && rec.pinSalt);

    if (!effectiveHasPin) {
      setIsLocked(false);
      setSetupStep((prev) => (prev === 'idle' ? 'create_pin' : prev));
      setLockHydrated(true);
      return;
    }

    // If user already has a PIN and we were in create_pin step, clear back to idle
    setSetupStep((prev) => (prev === 'create_pin' ? 'idle' : prev));

    const persisted = readPersistedLockState();
    if (persisted && persisted.userKey === lockUserKey) {
      if (persisted.locked || isAwayTimeoutExceeded(persisted.lastHiddenAt)) {
        writePersistedLockState({
          userKey: lockUserKey,
          locked: true,
          lastHiddenAt: null,
          lockedAt: persisted.lockedAt ?? Date.now(),
        });
        setIsLocked(true);
      } else if (persisted.lastHiddenAt !== null) {
        writePersistedLockState({
          userKey: lockUserKey,
          locked: false,
          lastHiddenAt: null,
          lockedAt: null,
        });
        setIsLocked(false);
      }
    } else {
      setIsLocked(false);
    }

    setLockHydrated(true);
  }, [
    cloudSession.checking,
    cloudSession.cloudSyncAvailable,
    cloudSession.user?.hasPin,
    isUserLoggedIn,
    lockUserKey,
    refreshLocalRecord,
  ]);

  // Away-time tracking via visibilitychange + pagehide (+ pageshow, focus, storage cross-tab sync)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!isUserLoggedIn || !hasPin || !lockHydrated) return;

    const markHidden = () => {
      const current = readPersistedLockState();
      if (current && current.userKey === lockUserKey && current.locked) {
        return;
      }
      if (current && current.userKey === lockUserKey && current.lastHiddenAt !== null) {
        return;
      }
      writePersistedLockState({
        userKey: lockUserKey,
        locked: false,
        lastHiddenAt: Date.now(),
        lockedAt: null,
      });
    };

    const checkResume = () => {
      if (document.visibilityState === 'hidden') return;
      const current = readPersistedLockState();
      if (!current || current.userKey !== lockUserKey) return;

      if (current.locked) {
        setIsLocked(true);
        return;
      }
      if (isAwayTimeoutExceeded(current.lastHiddenAt)) {
        writePersistedLockState({
          userKey: lockUserKey,
          locked: true,
          lastHiddenAt: null,
          lockedAt: Date.now(),
        });
        setIsLocked(true);
      } else if (current.lastHiddenAt !== null) {
        writePersistedLockState({
          userKey: lockUserKey,
          locked: false,
          lastHiddenAt: null,
          lockedAt: null,
        });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        markHidden();
      } else {
        checkResume();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCK_STATE_STORAGE_KEY) {
        const next = readPersistedLockState();
        if (next && next.userKey === lockUserKey) {
          setIsLocked(next.locked || isAwayTimeoutExceeded(next.lastHiddenAt));
        } else if (!next) {
          setIsLocked(false);
        }
      } else if (e.key === LOCK_RECORDS_STORAGE_KEY) {
        refreshLocalRecord(lockUserKey);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', markHidden);
    window.addEventListener('pageshow', checkResume);
    window.addEventListener('focus', checkResume);
    window.addEventListener('storage', onStorage);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', markHidden);
      window.removeEventListener('pageshow', checkResume);
      window.removeEventListener('focus', checkResume);
      window.removeEventListener('storage', onStorage);
    };
  }, [isUserLoggedIn, hasPin, lockHydrated, lockUserKey, refreshLocalRecord]);

  const setupMandatoryPin = useCallback(
    async (pin: string): Promise<ActionResult> => {
      if (!isValidSixDigitPin(pin)) {
        return { ok: false, error: 'PIN wajib berupa tepat 6 digit angka.' };
      }
      if (isWeakSixDigitPin(pin)) {
        return {
          ok: false,
          error:
            'PIN terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).',
        };
      }

      if (cloudSession.cloudSyncAvailable) {
        try {
          const res = await fetch('/api/auth/setup-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            return { ok: false, error: data.error ?? 'Gagal menyimpan PIN 6 digit.' };
          }
          // Store salted PBKDF2 hash locally via Web Crypto API for offline fallback
          try {
            await saveLocalPinHash(lockUserKey, pin);
            refreshLocalRecord(lockUserKey);
          } catch {
            // Non-fatal if Web Crypto unavailable; cloud hash is saved
          }
          await syncFromCloud();
        } catch {
          return { ok: false, error: 'Gagal menghubungi server. Periksa koneksi internet Anda.' };
        }
      } else {
        try {
          await saveLocalPinHash(lockUserKey, pin);
          refreshLocalRecord(lockUserKey);
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Gagal mengenkripsi PIN 6 digit.',
          };
        }
      }

      writePersistedLockState({
        userKey: lockUserKey,
        locked: false,
        lastHiddenAt: null,
        lockedAt: null,
      });
      setIsLocked(false);
      setSetupStep('optional_biometric');
      return { ok: true };
    },
    [cloudSession.cloudSyncAvailable, lockUserKey, refreshLocalRecord, syncFromCloud]
  );

  const completeSetupFlow = useCallback(() => {
    setSetupStep('idle');
    writePersistedLockState({
      userKey: lockUserKey,
      locked: false,
      lastHiddenAt: null,
      lockedAt: null,
    });
  }, [lockUserKey]);

  const openPinSetup = useCallback(() => {
    setSetupStep('create_pin');
  }, []);

  const changeUserPin = useCallback(
    async (currentPin: string, newPin: string): Promise<ActionResult> => {
      if (!isValidSixDigitPin(currentPin)) {
        return { ok: false, error: 'Masukkan PIN saat ini (6 digit angka).' };
      }
      if (!isValidSixDigitPin(newPin)) {
        return { ok: false, error: 'PIN baru wajib berupa tepat 6 digit angka.' };
      }
      if (isWeakSixDigitPin(newPin)) {
        return {
          ok: false,
          error:
            'PIN baru terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).',
        };
      }

      if (cloudSession.cloudSyncAvailable) {
        try {
          const res = await fetch('/api/auth/change-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPin, newPin }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            return { ok: false, error: data.error ?? 'Gagal mengubah PIN.' };
          }
          try {
            await saveLocalPinHash(lockUserKey, newPin);
            refreshLocalRecord(lockUserKey);
          } catch {
            // Non-fatal
          }
          await syncFromCloud();
          return { ok: true };
        } catch {
          return { ok: false, error: 'Gagal menghubungi server.' };
        }
      }

      const result = await changeLocalPin(lockUserKey, currentPin, newPin);
      if (result.ok) {
        refreshLocalRecord(lockUserKey);
      }
      return result;
    },
    [cloudSession.cloudSyncAvailable, lockUserKey, refreshLocalRecord, syncFromCloud]
  );

  const registerBiometric = useCallback(async (): Promise<ActionResult> => {
    // Strict dependency check: biometric registration MUST NEVER proceed without a 6-digit PIN
    if (!hasPin) {
      return {
        ok: false,
        error: 'Buat PIN 6 digit terlebih dahulu sebelum mendaftarkan biometrik.',
      };
    }

    if (cloudSession.cloudSyncAvailable) {
      const res = await registerDevicePasskey({
        memberId: activeMember?.id,
        memberName: activeMember?.name ?? displayName,
        promotion: true,
      });
      if (!res.ok) return res;
      await syncFromCloud();
      return { ok: true };
    }

    const res = await registerLocalBiometric(lockUserKey, displayName);
    if (!res.ok) return res;
    setLocalBiometrics(listLocalBiometrics(lockUserKey));
    return { ok: true };
  }, [hasPin, cloudSession.cloudSyncAvailable, activeMember, displayName, lockUserKey, syncFromCloud]);

  const removeBiometric = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (cloudSession.cloudSyncAvailable) {
        try {
          const res = await fetch('/api/auth/passkey/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            return { ok: false, error: errBody.error ?? 'Gagal menghapus biometrik.' };
          }
          await syncFromCloud();
          return { ok: true };
        } catch {
          return { ok: false, error: 'Gagal menghubungi server.' };
        }
      }

      deleteLocalBiometric(lockUserKey, id);
      setLocalBiometrics(listLocalBiometrics(lockUserKey));
      return { ok: true };
    },
    [cloudSession.cloudSyncAvailable, lockUserKey, syncFromCloud]
  );

  const unlockWithPin = useCallback(
    async (pin: string): Promise<ActionResult> => {
      if (!isValidSixDigitPin(pin)) {
        return { ok: false, error: 'PIN wajib berupa 6 digit angka.' };
      }

      if (cloudSession.cloudSyncAvailable) {
        try {
          const res = await fetch('/api/auth/verify-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin }),
          });
          if (res.ok) {
            try {
              await saveLocalPinHash(lockUserKey, pin);
              refreshLocalRecord(lockUserKey);
            } catch {
              // Non-fatal
            }
            writePersistedLockState({
              userKey: lockUserKey,
              locked: false,
              lastHiddenAt: null,
              lockedAt: null,
            });
            localFailCountRef.current = 0;
            localCooldownUntilRef.current = 0;
            setIsLocked(false);
            return { ok: true };
          }
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          return { ok: false, error: data.error ?? 'PIN tidak sesuai.' };
        } catch {
          // Offline fallback: verify against locally stored Web Crypto PBKDF2 hash
          const now = Date.now();
          if (localCooldownUntilRef.current > now) {
            const waitSec = Math.ceil((localCooldownUntilRef.current - now) / 1000);
            return { ok: false, error: `Tunggu ${waitSec} detik sebelum mencoba PIN lagi.` };
          }
          const ok = await verifyLocalPin(lockUserKey, pin);
          if (!ok) {
            localFailCountRef.current += 1;
            if (localFailCountRef.current >= LOCAL_MAX_FAILED_ATTEMPTS) {
              localCooldownUntilRef.current = now + LOCAL_COOLDOWN_MS;
              localFailCountRef.current = 0;
              return { ok: false, error: 'Terlalu banyak percobaan salah. Tunggu 30 detik.' };
            }
            return { ok: false, error: 'PIN tidak sesuai (mode offline).' };
          }
          localFailCountRef.current = 0;
          localCooldownUntilRef.current = 0;
          writePersistedLockState({
            userKey: lockUserKey,
            locked: false,
            lastHiddenAt: null,
            lockedAt: null,
          });
          setIsLocked(false);
          return { ok: true };
        }
      }

      const now = Date.now();
      if (localCooldownUntilRef.current > now) {
        const waitSec = Math.ceil((localCooldownUntilRef.current - now) / 1000);
        return { ok: false, error: `Terlalu banyak percobaan salah. Tunggu ${waitSec} detik.` };
      }

      const valid = await verifyLocalPin(lockUserKey, pin);
      if (!valid) {
        localFailCountRef.current += 1;
        if (localFailCountRef.current >= LOCAL_MAX_FAILED_ATTEMPTS) {
          localCooldownUntilRef.current = now + LOCAL_COOLDOWN_MS;
          localFailCountRef.current = 0;
          return {
            ok: false,
            error: 'Terlalu banyak percobaan salah. Coba lagi dalam 30 detik.',
          };
        }
        const remaining = LOCAL_MAX_FAILED_ATTEMPTS - localFailCountRef.current;
        return { ok: false, error: `PIN tidak sesuai. Sisa percobaan: ${remaining}.` };
      }

      localFailCountRef.current = 0;
      localCooldownUntilRef.current = 0;
      writePersistedLockState({
        userKey: lockUserKey,
        locked: false,
        lastHiddenAt: null,
        lockedAt: null,
      });
      setIsLocked(false);
      return { ok: true };
    },
    [cloudSession.cloudSyncAvailable, lockUserKey, refreshLocalRecord]
  );

  const unlockWithBiometric = useCallback(async (): Promise<ActionResult> => {
    if (!hasPin || !hasBiometric) {
      return { ok: false, error: 'Biometrik belum tersedia. Gunakan PIN 6 digit.' };
    }

    if (cloudSession.cloudSyncAvailable) {
      const res = await reauthWithPasskey();
      if (!res.ok) return res;
      writePersistedLockState({
        userKey: lockUserKey,
        locked: false,
        lastHiddenAt: null,
        lockedAt: null,
      });
      setIsLocked(false);
      return { ok: true };
    }

    const res = await verifyLocalBiometric(lockUserKey);
    if (!res.ok) return res;
    setLocalBiometrics(listLocalBiometrics(lockUserKey));
    writePersistedLockState({
      userKey: lockUserKey,
      locked: false,
      lastHiddenAt: null,
      lockedAt: null,
    });
    setIsLocked(false);
    return { ok: true };
  }, [hasPin, hasBiometric, cloudSession.cloudSyncAvailable, lockUserKey]);

  const logoutFromLock = useCallback(async () => {
    clearPersistedLockState();
    clearUserLockRecord(lockUserKey);
    localFailCountRef.current = 0;
    localCooldownUntilRef.current = 0;
    setIsLocked(false);
    setSetupStep('idle');
    setLocalPinConfigured(false);
    setLocalBiometrics([]);

    if (cloudSession.cloudSyncAvailable) {
      await logoutCloudSession();
    } else {
      clearAllData();
      setSetupStep('create_pin');
    }
  }, [cloudSession.cloudSyncAvailable, lockUserKey, logoutCloudSession, clearAllData]);

  const value: AppLockContextValue = useMemo(
    () => ({
      lockHydrated,
      isUserLoggedIn,
      isLocked,
      setupStep,
      hasPin,
      hasBiometric,
      biometricSupported,
      biometrics,
      setupMandatoryPin,
      completeSetupFlow,
      openPinSetup,
      changeUserPin,
      registerBiometric,
      removeBiometric,
      unlockWithPin,
      unlockWithBiometric,
      logoutFromLock,
    }),
    [
      lockHydrated,
      isUserLoggedIn,
      isLocked,
      setupStep,
      hasPin,
      hasBiometric,
      biometricSupported,
      biometrics,
      setupMandatoryPin,
      completeSetupFlow,
      openPinSetup,
      changeUserPin,
      registerBiometric,
      removeBiometric,
      unlockWithPin,
      unlockWithBiometric,
      logoutFromLock,
    ]
  );

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppLock(): AppLockContextValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) {
    throw new Error('useAppLock must be used inside AppLockProvider');
  }
  return ctx;
}
