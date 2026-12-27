import type { Category, FamilyMember, FinanceState, Transaction } from '../types/finance';

export const DEFAULT_MEMBERS: FamilyMember[] = [
  {
    id: 'mem-raka',
    name: 'Raka',
    roleLabel: 'Ayah',
    email: 'rakasoentoro@gmail.com',
    color: '#2563EB',
  },
  {
    id: 'mem-dina',
    name: 'Dina',
    roleLabel: 'Ibu',
    email: 'sweetylatte91@gmail.com',
    color: '#0D9488',
  },
  {
    id: 'mem-shared',
    name: 'Kas Bersama',
    roleLabel: 'Dana Keluarga',
    color: '#059669',
    isSharedPool: true,
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  // Income
  { id: 'cat-salary', name: 'Gaji & Tunjangan', type: 'income', icon: 'Briefcase', color: '#059669' },
  { id: 'cat-freelance', name: 'Proyek & Usaha', type: 'income', icon: 'Laptop', color: '#0D9488' },
  { id: 'cat-invest-yield', name: 'Dividen & Bunga', type: 'income', icon: 'TrendUp', color: '#0284C7' },
  { id: 'cat-bonus', name: 'Bonus & Cashback', type: 'income', icon: 'Gift', color: '#16A34A' },
  { id: 'cat-other-in', name: 'Pemasukan Lainnya', type: 'income', icon: 'PlusCircle', color: '#475569' },

  // Expense
  { id: 'cat-food', name: 'Makanan & Minuman', type: 'expense', icon: 'ForkKnife', color: '#D97706' },
  { id: 'cat-groceries', name: 'Belanja Harian', type: 'expense', icon: 'ShoppingBasket', color: '#EA580C' },
  { id: 'cat-housing', name: 'Hunian & Sewa', type: 'expense', icon: 'House', color: '#2563EB' },
  { id: 'cat-utilities', name: 'Tagihan & Utilitas', type: 'expense', icon: 'Lightning', color: '#0284C7' },
  { id: 'cat-transport', name: 'Transportasi', type: 'expense', icon: 'Car', color: '#0891B2' },
  { id: 'cat-health', name: 'Kesehatan & Kebugaran', type: 'expense', icon: 'Heartbeat', color: '#E11D48' },
  { id: 'cat-lifestyle', name: 'Hiburan & Langganan', type: 'expense', icon: 'FilmStrip', color: '#0D9488' },
  { id: 'cat-shopping', name: 'Belanja Keluarga', type: 'expense', icon: 'ShoppingBag', color: '#B45309' },
  { id: 'cat-education', name: 'Edukasi & Buku', type: 'expense', icon: 'BookOpen', color: '#0369A1' },
  { id: 'cat-saving-alloc', name: 'Alokasi Target', type: 'expense', icon: 'PiggyBank', color: '#059669' },
  { id: 'cat-other-out', name: 'Pengeluaran Lainnya', type: 'expense', icon: 'DotsThreeCircle', color: '#64748B' },
];

const ACCOUNT_DEFAULT_OWNER: Record<string, string> = {
  'acc-bca': 'mem-raka',
  'acc-jago': 'mem-dina',
  'acc-gopay': 'mem-raka',
  'acc-bibit': 'mem-shared',
  'acc-cash': 'mem-shared',
  'acc-cc': 'mem-dina',
};

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatYMD(d);
}

function monthDay(monthsBack: number, dayOfMonth: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(dayOfMonth, maxDay));
  if (monthsBack === 0 && target > now) {
    target.setDate(Math.max(1, now.getDate() - 1));
  }
  return formatYMD(target);
}

function monthsAhead(months: number, dayOfMonth: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + months, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(dayOfMonth, maxDay));
  return formatYMD(target);
}

function upcomingDay(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return formatYMD(d);
}

function generateSeedTransactions(): Transaction[] {
  const tx: Transaction[] = [];
  let seq = 1;
  const push = (item: Omit<Transaction, 'id' | 'createdAt'>) => {
    tx.push({
      ...item,
      memberId: item.memberId ?? ACCOUNT_DEFAULT_OWNER[item.accountId] ?? 'mem-shared',
      id: `tx-seed-${seq++}`,
      createdAt: new Date(`${item.date}T09:30:00`).toISOString(),
    });
  };

  const monthlyProfiles = [
    { m: 5, salaryA: 12500000, salaryB: 7200000, food: 2150000, groceries: 1650000, transport: 820000, shopping: 1200000, lifestyle: 540000, health: 380000 },
    { m: 4, salaryA: 12500000, salaryB: 6850000, food: 2380000, groceries: 1580000, transport: 910000, shopping: 760000, lifestyle: 620000, health: 250000 },
    { m: 3, salaryA: 13000000, salaryB: 8400000, food: 2220000, groceries: 1490000, transport: 780000, shopping: 1680000, lifestyle: 480000, health: 520000 },
    { m: 2, salaryA: 13000000, salaryB: 7500000, food: 2510000, groceries: 1720000, transport: 870000, shopping: 940000, lifestyle: 710000, health: 300000 },
    { m: 1, salaryA: 13500000, salaryB: 8100000, food: 2290000, groceries: 1590000, transport: 840000, shopping: 1120000, lifestyle: 590000, health: 410000 },
  ];

  for (const p of monthlyProfiles) {
    push({
      type: 'income',
      amount: p.salaryA,
      date: monthDay(p.m, 25),
      description: 'Gaji Bulanan Raka',
      merchant: 'PT Teknologi Nusantara',
      categoryId: 'cat-salary',
      accountId: 'acc-bca',
      memberId: 'mem-raka',
    });
    push({
      type: 'income',
      amount: p.salaryB,
      date: monthDay(p.m, 26),
      description: 'Penghasilan & Proyek Dina',
      merchant: 'Studio Kreatif Mandiri',
      categoryId: 'cat-freelance',
      accountId: 'acc-jago',
      memberId: 'mem-dina',
    });
    push({
      type: 'income',
      amount: 460000,
      date: monthDay(p.m, 28),
      description: 'Imbal Hasil Reksa Dana Keluarga',
      merchant: 'Bibit',
      categoryId: 'cat-invest-yield',
      accountId: 'acc-bibit',
      memberId: 'mem-shared',
    });
    push({
      type: 'expense',
      amount: 3200000,
      date: monthDay(p.m, 2),
      description: 'Cicilan / Sewa Hunian Keluarga',
      merchant: 'Green Residence',
      categoryId: 'cat-housing',
      accountId: 'acc-bca',
      memberId: 'mem-raka',
    });
    push({
      type: 'expense',
      amount: 785000,
      date: monthDay(p.m, 5),
      description: 'Listrik PLN & Internet Fiber Rumah',
      merchant: 'PLN / Biznet',
      categoryId: 'cat-utilities',
      accountId: 'acc-bca',
      memberId: 'mem-raka',
    });
    push({
      type: 'expense',
      amount: p.food,
      date: monthDay(p.m, 18),
      description: 'Konsumsi & Makan Bersama',
      merchant: 'Berbagai Merchant QRIS',
      categoryId: 'cat-food',
      accountId: 'acc-gopay',
      memberId: 'mem-raka',
    });
    push({
      type: 'expense',
      amount: p.groceries,
      date: monthDay(p.m, 11),
      description: 'Belanja Dapur & Kebutuhan Rumah',
      merchant: 'Ranch Market / Superindo',
      categoryId: 'cat-groceries',
      accountId: 'acc-jago',
      memberId: 'mem-dina',
    });
    push({
      type: 'expense',
      amount: p.transport,
      date: monthDay(p.m, 16),
      description: 'BBM, Tol & Transportasi',
      merchant: 'Pertamina / Grab',
      categoryId: 'cat-transport',
      accountId: 'acc-gopay',
      memberId: 'mem-raka',
    });
    push({
      type: 'expense',
      amount: p.shopping,
      date: monthDay(p.m, 20),
      description: 'Perlengkapan Rumah & Pribadi',
      merchant: 'Tokopedia',
      categoryId: 'cat-shopping',
      accountId: 'acc-cc',
      memberId: 'mem-dina',
    });
    push({
      type: 'expense',
      amount: p.lifestyle,
      date: monthDay(p.m, 9),
      description: 'Langganan Streaming & Rekreasi Keluarga',
      merchant: 'Spotify Family, Netflix, XXI',
      categoryId: 'cat-lifestyle',
      accountId: 'acc-cc',
      memberId: 'mem-dina',
    });
    push({
      type: 'expense',
      amount: p.health,
      date: monthDay(p.m, 13),
      description: 'Vitamin, Apotek & Olahraga',
      merchant: 'Apotek & Gym',
      categoryId: 'cat-health',
      accountId: 'acc-jago',
      memberId: 'mem-dina',
    });
    push({
      type: 'transfer',
      amount: 4000000,
      date: monthDay(p.m, 27),
      description: 'Setoran Rutin Tabungan Bersama',
      categoryId: 'cat-saving-alloc',
      accountId: 'acc-bca',
      toAccountId: 'acc-bibit',
      memberId: 'mem-raka',
    });
  }

  // Current month detailed multi-member unified ledger transactions
  push({
    type: 'income',
    amount: 13500000,
    date: monthDay(0, 1),
    description: 'Gaji Bulanan Raka',
    merchant: 'PT Teknologi Nusantara',
    categoryId: 'cat-salary',
    accountId: 'acc-bca',
    memberId: 'mem-raka',
    notes: 'Payroll bulanan utama',
  });
  push({
    type: 'income',
    amount: 7850000,
    date: daysAgo(6),
    description: 'Penghasilan Proyek Desain Dina',
    merchant: 'Karya Digital Studio',
    categoryId: 'cat-freelance',
    accountId: 'acc-jago',
    memberId: 'mem-dina',
    notes: 'Termin bulanan klien',
  });
  push({
    type: 'income',
    amount: 485000,
    date: daysAgo(4),
    description: 'Dividen Reksa Dana Bersama',
    merchant: 'Bibit',
    categoryId: 'cat-invest-yield',
    accountId: 'acc-bibit',
    memberId: 'mem-shared',
  });
  push({
    type: 'expense',
    amount: 3200000,
    date: monthDay(0, 2),
    description: 'Sewa / Cicilan Hunian Keluarga',
    merchant: 'Green Residence',
    categoryId: 'cat-housing',
    accountId: 'acc-bca',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 465000,
    date: monthDay(0, 3),
    description: 'Tagihan Internet Fiber Rumah',
    merchant: 'Biznet Home',
    categoryId: 'cat-utilities',
    accountId: 'acc-bca',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 350000,
    date: monthDay(0, 4),
    description: 'Token Listrik PLN Rumah',
    merchant: 'PLN Mobile',
    categoryId: 'cat-utilities',
    accountId: 'acc-gopay',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 845000,
    date: daysAgo(9),
    description: 'Belanja Mingguan Sayur, Buah & Protein',
    merchant: 'Grand Lucky Superstore',
    categoryId: 'cat-groceries',
    accountId: 'acc-jago',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 625000,
    date: daysAgo(3),
    description: 'Stok Beras, Susu & Kebutuhan Dapur',
    merchant: 'Superindo',
    categoryId: 'cat-groceries',
    accountId: 'acc-jago',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 315000,
    date: daysAgo(8),
    description: 'Makan Malam Keluarga Akhir Pekan',
    merchant: 'Sate Khas Senayan',
    categoryId: 'cat-food',
    accountId: 'acc-cc',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 148000,
    date: daysAgo(5),
    description: 'Makan Siang & Kopi Kerja',
    merchant: 'Kopi Kenangan / Bakmi GM',
    categoryId: 'cat-food',
    accountId: 'acc-gopay',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 420000,
    date: daysAgo(2),
    description: 'Catering Makan Siang Rumah',
    merchant: 'Yellow Fit Kitchen',
    categoryId: 'cat-food',
    accountId: 'acc-jago',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 72000,
    date: daysAgo(0),
    description: 'Kopi Pagi & Roti',
    merchant: 'Fore Coffee',
    categoryId: 'cat-food',
    accountId: 'acc-gopay',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 320000,
    date: daysAgo(7),
    description: 'Isi BBM Pertamax Mobil Keluarga',
    merchant: 'SPBU Pertamina',
    categoryId: 'cat-transport',
    accountId: 'acc-gopay',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 195000,
    date: daysAgo(1),
    description: 'Top-up E-Money Tol & Parkir',
    merchant: 'Mandiri e-Money',
    categoryId: 'cat-transport',
    accountId: 'acc-bca',
    memberId: 'mem-raka',
  });
  push({
    type: 'expense',
    amount: 450000,
    date: daysAgo(6),
    description: 'Asuransi & Vitamin Keluarga',
    merchant: 'Guardian / Apotek',
    categoryId: 'cat-health',
    accountId: 'acc-cc',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 265000,
    date: daysAgo(5),
    description: 'Paket Spotify Family, Netflix & iCloud+',
    merchant: 'Apple / Spotify',
    categoryId: 'cat-lifestyle',
    accountId: 'acc-cc',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 890000,
    date: daysAgo(4),
    description: 'Perlengkapan Rumah Tangga & Olahraga',
    merchant: 'Tokopedia Official',
    categoryId: 'cat-shopping',
    accountId: 'acc-cc',
    memberId: 'mem-dina',
  });
  push({
    type: 'expense',
    amount: 245000,
    date: daysAgo(1),
    description: 'Buku Bacaan & Materi Kursus',
    merchant: 'Gramedia',
    categoryId: 'cat-education',
    accountId: 'acc-cash',
    memberId: 'mem-shared',
  });
  push({
    type: 'transfer',
    amount: 4000000,
    date: daysAgo(5),
    description: 'Setoran Bulanan Raka ke Investasi Keluarga',
    categoryId: 'cat-saving-alloc',
    accountId: 'acc-bca',
    toAccountId: 'acc-bibit',
    memberId: 'mem-raka',
  });
  push({
    type: 'transfer',
    amount: 2000000,
    date: daysAgo(4),
    description: 'Setoran Bulanan Dina ke Investasi Keluarga',
    categoryId: 'cat-saving-alloc',
    accountId: 'acc-jago',
    toAccountId: 'acc-bibit',
    memberId: 'mem-dina',
  });
  push({
    type: 'transfer',
    amount: 1500000,
    date: daysAgo(7),
    description: 'Top-up GoPay Operasional Harian',
    categoryId: 'cat-saving-alloc',
    accountId: 'acc-bca',
    toAccountId: 'acc-gopay',
    memberId: 'mem-raka',
  });

  return tx.sort((a, b) => b.date.localeCompare(a.date));
}

export function createSeedState(): FinanceState {
  return {
    members: DEFAULT_MEMBERS,
    accounts: [
      {
        id: 'acc-bca',
        name: 'Rekening BCA Raka',
        institution: 'Bank Central Asia',
        type: 'bank',
        ownerMemberId: 'mem-raka',
        initialBalance: 14800000,
        lastFour: '4821',
        color: '#2563EB',
        includeInNetWorth: true,
      },
      {
        id: 'acc-jago',
        name: 'Kantong Operasional Dina',
        institution: 'Bank Jago',
        type: 'bank',
        ownerMemberId: 'mem-dina',
        initialBalance: 9400000,
        lastFour: '9034',
        color: '#0D9488',
        includeInNetWorth: true,
      },
      {
        id: 'acc-gopay',
        name: 'GoPay & QRIS Raka',
        institution: 'GoTo Financial',
        type: 'ewallet',
        ownerMemberId: 'mem-raka',
        initialBalance: 19200000,
        lastFour: '0812',
        color: '#0284C7',
        includeInNetWorth: true,
      },
      {
        id: 'acc-bibit',
        name: 'Portofolio Reksa Dana Keluarga',
        institution: 'Bibit Investasi',
        type: 'investment',
        ownerMemberId: 'mem-shared',
        initialBalance: 42500000,
        lastFour: 'RDPU',
        color: '#059669',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cash',
        name: 'Kas Tunai Rumah Tangga',
        institution: 'Kas Bersama',
        type: 'cash',
        ownerMemberId: 'mem-shared',
        initialBalance: 2150000,
        color: '#64748B',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cc',
        name: 'Kartu Kredit Mandiri Dina',
        institution: 'Bank Mandiri',
        type: 'credit',
        ownerMemberId: 'mem-dina',
        initialBalance: 12450000,
        creditLimit: 25000000,
        lastFour: '7741',
        color: '#D97706',
        includeInNetWorth: true,
      },
    ],
    categories: DEFAULT_CATEGORIES,
    transactions: generateSeedTransactions(),
    budgets: [
      { id: 'bdg-1', categoryId: 'cat-food', monthlyLimit: 2500000, alertThreshold: 0.8 },
      { id: 'bdg-2', categoryId: 'cat-groceries', monthlyLimit: 2000000, alertThreshold: 0.8 },
      { id: 'bdg-3', categoryId: 'cat-transport', monthlyLimit: 900000, alertThreshold: 0.8 },
      { id: 'bdg-4', categoryId: 'cat-shopping', monthlyLimit: 1200000, alertThreshold: 0.8 },
      { id: 'bdg-5', categoryId: 'cat-lifestyle', monthlyLimit: 600000, alertThreshold: 0.8 },
      { id: 'bdg-6', categoryId: 'cat-utilities', monthlyLimit: 1000000, alertThreshold: 0.8 },
    ],
    goals: [
      {
        id: 'goal-1',
        name: 'Dana Darurat Keluarga 6 Bulan',
        targetAmount: 60000000,
        currentAmount: 46500000,
        deadline: monthsAhead(5, 1),
        icon: 'ShieldCheck',
        color: '#059669',
        notes: 'Likuid di Reksa Dana Pasar Uang & Deposito',
      },
      {
        id: 'goal-2',
        name: 'Liburan Keluarga Autumn Jepang',
        targetAmount: 35000000,
        currentAmount: 19200000,
        deadline: monthsAhead(8, 15),
        icon: 'AirplaneTilt',
        color: '#0284C7',
        notes: 'Tiket PP keluarga, JR Pass, hotel 7 malam',
      },
      {
        id: 'goal-3',
        name: 'Renovasi Ruang Kerja Rumah',
        targetAmount: 22000000,
        currentAmount: 14800000,
        deadline: monthsAhead(4, 20),
        icon: 'Desktop',
        color: '#2563EB',
        notes: 'Meja ergonomis, pencahayaan & perangkat kerja',
      },
      {
        id: 'goal-4',
        name: 'Dana Pendidikan & Properti',
        targetAmount: 150000000,
        currentAmount: 58000000,
        deadline: monthsAhead(24, 1),
        icon: 'Buildings',
        color: '#B45309',
        notes: 'Target investasi jangka menengah bersama',
      },
    ],
    recurring: [
      {
        id: 'rec-1',
        title: 'Gaji Bulanan Raka',
        type: 'income',
        amount: 13500000,
        categoryId: 'cat-salary',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(12),
        active: true,
        autoNote: 'Payroll PT Teknologi Nusantara',
      },
      {
        id: 'rec-2',
        title: 'Sewa / Cicilan Hunian Keluarga',
        type: 'expense',
        amount: 3200000,
        categoryId: 'cat-housing',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(4),
        active: true,
        autoNote: 'Jatuh tempo setiap awal bulan',
      },
      {
        id: 'rec-3',
        title: 'Internet Fiber Biznet Rumah',
        type: 'expense',
        amount: 465000,
        categoryId: 'cat-utilities',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(6),
        active: true,
      },
      {
        id: 'rec-4',
        title: 'Asuransi Kesehatan Keluarga',
        type: 'expense',
        amount: 850000,
        categoryId: 'cat-health',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(2),
        active: true,
        autoNote: 'Polis proteksi kesehatan keluarga',
      },
      {
        id: 'rec-5',
        title: 'Paket Streaming Keluarga (Spotify + Netflix)',
        type: 'expense',
        amount: 265000,
        categoryId: 'cat-lifestyle',
        accountId: 'acc-cc',
        frequency: 'monthly',
        nextDueDate: upcomingDay(9),
        active: true,
      },
    ],
    settings: {
      currency: 'IDR',
      colorScheme: 'system',
      privacyMode: false,
      userName: 'Raka',
      familyName: 'Keluarga Raka',
      activeMemberId: 'mem-raka',
      monthlyIncomeTarget: 22000000,
    },
  };
}

export function createEmptyState(): FinanceState {
  return {
    members: [
      { id: 'mem-a', name: 'Anggota A', roleLabel: 'Ayah / Pengelola', color: '#2563EB' },
      { id: 'mem-b', name: 'Anggota B', roleLabel: 'Ibu / Pasangan', color: '#0D9488' },
      { id: 'mem-shared', name: 'Kas Bersama', roleLabel: 'Dana Keluarga', color: '#059669', isSharedPool: true },
    ],
    accounts: [
      {
        id: 'acc-main-1',
        name: 'Rekening Anggota A',
        institution: 'Bank Pribadi',
        type: 'bank',
        ownerMemberId: 'mem-a',
        initialBalance: 0,
        color: '#2563EB',
        includeInNetWorth: true,
      },
      {
        id: 'acc-main-2',
        name: 'Rekening Anggota B',
        institution: 'Bank Pribadi',
        type: 'bank',
        ownerMemberId: 'mem-b',
        initialBalance: 0,
        color: '#0D9488',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cash-1',
        name: 'Kas Bersama Keluarga',
        institution: 'Kas',
        type: 'cash',
        ownerMemberId: 'mem-shared',
        initialBalance: 0,
        color: '#059669',
        includeInNetWorth: true,
      },
    ],
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    budgets: [],
    goals: [],
    recurring: [],
    settings: {
      currency: 'IDR',
      colorScheme: 'system',
      privacyMode: false,
      userName: 'Keluarga',
      familyName: 'Keuangan Keluarga',
      activeMemberId: 'mem-a',
      monthlyIncomeTarget: 15000000,
    },
  };
}
