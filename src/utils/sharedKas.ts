import type { Account, FamilyMember } from '../types/finance';

export const SHARED_POOL_MEMBER_ID = 'mem-shared';
export const DEFAULT_SHARED_KAS_ACCOUNT_ID = 'acc-kas-bersama';

export function createDefaultSharedMember(): FamilyMember {
  return {
    id: SHARED_POOL_MEMBER_ID,
    name: 'Kas Bersama',
    roleLabel: 'Dana Keluarga',
    color: '#059669',
    isSharedPool: true,
  };
}

export function createDefaultSharedKasAccount(
  ownerMemberId: string = SHARED_POOL_MEMBER_ID
): Account {
  return {
    id: DEFAULT_SHARED_KAS_ACCOUNT_ID,
    name: 'Kas Bersama Keluarga',
    institution: 'Kas Bersama',
    type: 'cash',
    brandKey: 'cash',
    ownerMemberId,
    initialBalance: 0,
    color: '#059669',
    includeInNetWorth: true,
    isShared: true,
  };
}

export function getSharedMemberIds(members: FamilyMember[]): Set<string> {
  const ids = new Set<string>();
  for (const m of members) {
    if (m.isSharedPool || m.id === SHARED_POOL_MEMBER_ID) {
      ids.add(m.id);
    }
  }
  return ids;
}

export function isSharedAccount(account: Account, sharedMemberIds: Set<string>): boolean {
  return Boolean(account.isShared) || sharedMemberIds.has(account.ownerMemberId);
}

export function getSharedAccounts(accounts: Account[], members: FamilyMember[]): Account[] {
  const sharedMemberIds = getSharedMemberIds(members);
  return accounts.filter((acc) => isSharedAccount(acc, sharedMemberIds));
}

export function getPersonalAccounts(accounts: Account[], members: FamilyMember[]): Account[] {
  const sharedMemberIds = getSharedMemberIds(members);
  return accounts.filter((acc) => !isSharedAccount(acc, sharedMemberIds));
}

export function getPrimarySharedKasAccount(
  accounts: Account[],
  members: FamilyMember[]
): Account | undefined {
  const sharedAccounts = getSharedAccounts(accounts, members);
  if (sharedAccounts.length === 0) return undefined;

  return (
    sharedAccounts.find((a) => a.id === DEFAULT_SHARED_KAS_ACCOUNT_ID) ??
    sharedAccounts.find((a) => a.id === 'acc-cash-1' || a.id === 'acc-cash') ??
    sharedAccounts.find((a) => a.name.toLowerCase().includes('kas bersama')) ??
    sharedAccounts.find((a) => a.institution.toLowerCase().includes('kas bersama')) ??
    sharedAccounts.find((a) => a.type === 'cash') ??
    sharedAccounts[0]
  );
}

export function ensureSharedKasInState(
  members: FamilyMember[],
  accounts: Account[]
): { members: FamilyMember[]; accounts: Account[]; changed: boolean } {
  let changed = false;

  let nextMembers = members;
  const hasSharedMember = members.some(
    (m) => Boolean(m.isSharedPool) || m.id === SHARED_POOL_MEMBER_ID
  );

  if (!hasSharedMember) {
    nextMembers = [...members, createDefaultSharedMember()];
    changed = true;
  } else {
    const needsFlagPatch = members.some(
      (m) => m.id === SHARED_POOL_MEMBER_ID && !m.isSharedPool
    );
    if (needsFlagPatch) {
      nextMembers = members.map((m) =>
        m.id === SHARED_POOL_MEMBER_ID && !m.isSharedPool ? { ...m, isSharedPool: true } : m
      );
      changed = true;
    }
  }

  const sharedMemberIds = getSharedMemberIds(nextMembers);
  const primarySharedMemberId =
    nextMembers.find((m) => sharedMemberIds.has(m.id))?.id ?? SHARED_POOL_MEMBER_ID;

  let nextAccounts = accounts.map((acc) => {
    if (acc.isShared && !sharedMemberIds.has(acc.ownerMemberId)) {
      changed = true;
      return { ...acc, ownerMemberId: primarySharedMemberId };
    }
    if (sharedMemberIds.has(acc.ownerMemberId) && acc.isShared !== true) {
      changed = true;
      return { ...acc, isShared: true };
    }
    return acc;
  });

  if (!nextAccounts.some((a) => isSharedAccount(a, sharedMemberIds))) {
    nextAccounts = [...nextAccounts, createDefaultSharedKasAccount(primarySharedMemberId)];
    changed = true;
  }

  const primaryShared = getPrimarySharedKasAccount(nextAccounts, nextMembers);
  if (primaryShared && !primaryShared.includeInNetWorth) {
    nextAccounts = nextAccounts.map((a) =>
      a.id === primaryShared.id ? { ...a, includeInNetWorth: true } : a
    );
    changed = true;
  }

  return { members: nextMembers, accounts: nextAccounts, changed };
}
