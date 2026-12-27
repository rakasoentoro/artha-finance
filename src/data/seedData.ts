import type { Category, FinanceState, Transaction } from '../types/finance';

export const DEFAULT_CATEGORIES: Category[] = [
  // Income
  { id: 'cat-salary', name: 'Gaji & Tunjangan', type: 'income', icon: 'Briefcase', color: '#059669' },
  { id: 'cat-freelance', name: 'Proyek & Freelance', type: 'income', icon: 'Laptop', color: '#0D9488' },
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
  { id: 'cat-shopping', name: 'Belanja Pribadi', type: 'expense', icon: 'ShoppingBag', color: '#B45309' },
  { id: 'cat-education', name: 'Edukasi & Buku', type: 'expense', icon: 'BookOpen', color: '#0369A1' },
  { id: 'cat-saving-alloc', name: 'Alokasi Target', type: 'expense', icon: 'PiggyBank', color: '#059669' },
  { id: 'cat-other-out', name: 'Pengeluaran Lainnya', type: 'expense', icon: 'DotsThreeCircle', color: '#64748B' },
];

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
  // Ensure date is not in the future for current month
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
      id: `tx-seed-${seq++}`,
      createdAt: new Date(`${item.date}T09:30:00`).toISOString(),
    });
  };

  // Generate 5 previous months of realistic Indonesian household cashflow
  const monthlyProfiles = [
    { m: 5, salary: 14500000, freelance: 2800000, food: 2150000, groceries: 1450000, transport: 820000, shopping: 1200000, lifestyle: 540000, health: 380000 },
    { m: 4, salary: 14500000, freelance: 1650000, food: 2380000, groceries: 1580000, transport: 910000, shopping: 760000, lifestyle: 620000, health: 250000 },
    { m: 3, salary: 15000000, freelance: 3900000, food: 2220000, groceries: 1390000, transport: 780000, shopping: 1680000, lifestyle: 480000, health: 520000 },
    { m: 2, salary: 15000000, freelance: 2200000, food: 2510000, groceries: 1620000, transport: 870000, shopping: 940000, lifestyle: 710000, health: 300000 },
    { m: 1, salary: 15500000, freelance: 4100000, food: 2290000, groceries: 1490000, transport: 840000, shopping: 1120000, lifestyle: 590000, health: 410000 },
  ];

  for (const p of monthlyProfiles) {
    push({
      type: 'income',
      amount: p.salary,
      date: monthDay(p.m, 25),
      description: 'Gaji Bulanan',
      merchant: 'PT Teknologi Nusantara',
      categoryId: 'cat-salary',
      accountId: 'acc-bca',
      notes: 'Payroll bulanan otomatis',
    });
    push({
      type: 'income',
      amount: p.freelance,
      date: monthDay(p.m, 14),
      description: 'Desain Produk & Konsultasi UI',
      merchant: 'Klien Studio Digital',
      categoryId: 'cat-freelance',
      accountId: 'acc-jago',
    });
    push({
      type: 'income',
      amount: 420000,
      date: monthDay(p.m, 28),
      description: 'Imbal Hasil Reksa Dana Pasar Uang',
      merchant: 'Bibit',
      categoryId: 'cat-invest-yield',
      accountId: 'acc-bibit',
    });
    push({
      type: 'expense',
      amount: 3200000,
      date: monthDay(p.m, 2),
      description: 'Sewa Apartemen Bulanan',
      merchant: 'Green Residence',
      categoryId: 'cat-housing',
      accountId: 'acc-bca',
    });
    push({
      type: 'expense',
      amount: 785000,
      date: monthDay(p.m, 5),
      description: 'Listrik PLN & Internet Fiber',
      merchant: 'PLN / Biznet',
      categoryId: 'cat-utilities',
      accountId: 'acc-bca',
    });
    push({
      type: 'expense',
      amount: p.food,
      date: monthDay(p.m, 18),
      description: 'Konsumsi & Kopi Bulanan',
      merchant: 'Berbagai Merchant QRIS',
      categoryId: 'cat-food',
      accountId: 'acc-gopay',
    });
    push({
      type: 'expense',
      amount: p.groceries,
      date: monthDay(p.m, 11),
      description: 'Belanja Kebutuhan Dapur & Rumah',
      merchant: 'Ranch Market / Hypermart',
      categoryId: 'cat-groceries',
      accountId: 'acc-jago',
    });
    push({
      type: 'expense',
      amount: p.transport,
      date: monthDay(p.m, 16),
      description: 'BBM, Tol & Transportasi Online',
      merchant: 'Pertamina / Grab',
      categoryId: 'cat-transport',
      accountId: 'acc-gopay',
    });
    push({
      type: 'expense',
      amount: p.shopping,
      date: monthDay(p.m, 20),
      description: 'Kebutuhan Pribadi & Pakaian',
      merchant: 'Tokopedia',
      categoryId: 'cat-shopping',
      accountId: 'acc-cc',
    });
    push({
      type: 'expense',
      amount: p.lifestyle,
      date: monthDay(p.m, 9),
      description: 'Langganan Streaming & Hiburan',
      merchant: 'Spotify, Netflix, Bioskop',
      categoryId: 'cat-lifestyle',
      accountId: 'acc-cc',
    });
    push({
      type: 'expense',
      amount: p.health,
      date: monthDay(p.m, 13),
      description: 'Keanggotaan Gym & Vitamin',
      merchant: 'Fitness & Apotek',
      categoryId: 'cat-health',
      accountId: 'acc-jago',
    });
    push({
      type: 'transfer',
      amount: 3500000,
      date: monthDay(p.m, 26),
      description: 'Auto-debet Investasi Bulanan',
      categoryId: 'cat-saving-alloc',
      accountId: 'acc-bca',
      toAccountId: 'acc-bibit',
    });
  }

  // Current month detailed granular transactions so ledger feels authentic & rich
  push({
    type: 'income',
    amount: 15500000,
    date: monthDay(0, 1),
    description: 'Gaji Bulanan',
    merchant: 'PT Teknologi Nusantara',
    categoryId: 'cat-salary',
    accountId: 'acc-bca',
    notes: 'Gaji pokok + tunjangan kinerja',
    tags: ['rutin', 'utama'],
  });
  push({
    type: 'income',
    amount: 3250000,
    date: daysAgo(6),
    description: 'Sprint Audit UI Aplikasi Mobile',
    merchant: 'Karya Digital Studio',
    categoryId: 'cat-freelance',
    accountId: 'acc-jago',
    notes: 'Pelunasan termin 2',
    tags: ['freelance'],
  });
  push({
    type: 'income',
    amount: 485000,
    date: daysAgo(4),
    description: 'Dividen Reksa Dana Pendapatan Tetap',
    merchant: 'Bibit',
    categoryId: 'cat-invest-yield',
    accountId: 'acc-bibit',
    tags: ['pasif'],
  });
  push({
    type: 'expense',
    amount: 3200000,
    date: monthDay(0, 2),
    description: 'Sewa Apartemen Bulanan',
    merchant: 'Green Residence',
    categoryId: 'cat-housing',
    accountId: 'acc-bca',
    tags: ['tetap'],
  });
  push({
    type: 'expense',
    amount: 465000,
    date: monthDay(0, 3),
    description: 'Tagihan Internet Biznet Home',
    merchant: 'Biznet Networks',
    categoryId: 'cat-utilities',
    accountId: 'acc-bca',
    tags: ['tagihan'],
  });
  push({
    type: 'expense',
    amount: 350000,
    date: monthDay(0, 4),
    description: 'Token Listrik PLN Prabayar',
    merchant: 'PLN Mobile',
    categoryId: 'cat-utilities',
    accountId: 'acc-gopay',
    tags: ['tagihan'],
  });
  push({
    type: 'expense',
    amount: 845000,
    date: daysAgo(9),
    description: 'Belanja Mingguan Sayur, Buah & Protein',
    merchant: 'Grand Lucky Superstore',
    categoryId: 'cat-groceries',
    accountId: 'acc-jago',
    tags: ['dapur'],
  });
  push({
    type: 'expense',
    amount: 625000,
    date: daysAgo(3),
    description: 'Stok Beras, Kopi & Kebutuhan Rumah',
    merchant: 'Superindo',
    categoryId: 'cat-groceries',
    accountId: 'acc-jago',
  });
  push({
    type: 'expense',
    amount: 215000,
    date: daysAgo(8),
    description: 'Makan Malam Bersama Tim',
    merchant: 'Sate Khas Senayan',
    categoryId: 'cat-food',
    accountId: 'acc-cc',
  });
  push({
    type: 'expense',
    amount: 148000,
    date: daysAgo(5),
    description: 'Makan Siang & Matcha Latte',
    merchant: 'Kopi Kenangan / Bakmi GM',
    categoryId: 'cat-food',
    accountId: 'acc-gopay',
  });
  push({
    type: 'expense',
    amount: 485000,
    date: daysAgo(2),
    description: 'Makan Siang Mingguan & Catering Sehat',
    merchant: 'Yellow Fit Kitchen',
    categoryId: 'cat-food',
    accountId: 'acc-gopay',
  });
  push({
    type: 'expense',
    amount: 72000,
    date: daysAgo(0),
    description: 'Kopi Pagi & Croissant',
    merchant: 'Fore Coffee',
    categoryId: 'cat-food',
    accountId: 'acc-gopay',
    notes: 'QRIS pagi sebelum meeting',
  });
  push({
    type: 'expense',
    amount: 320000,
    date: daysAgo(7),
    description: 'Isi BBM Pertamax Full Tank',
    merchant: 'SPBU Pertamina',
    categoryId: 'cat-transport',
    accountId: 'acc-gopay',
  });
  push({
    type: 'expense',
    amount: 195000,
    date: daysAgo(1),
    description: 'Top-up E-Money Tol & Parkir',
    merchant: 'Mandiri e-Money',
    categoryId: 'cat-transport',
    accountId: 'acc-bca',
  });
  push({
    type: 'expense',
    amount: 135000,
    date: daysAgo(3),
    description: 'Transportasi Online ke Bandara',
    merchant: 'GrabCar',
    categoryId: 'cat-transport',
    accountId: 'acc-gopay',
  });
  push({
    type: 'expense',
    amount: 450000,
    date: daysAgo(6),
    description: 'Keanggotaan Gym Bulanan',
    merchant: 'Celebrity Fitness',
    categoryId: 'cat-health',
    accountId: 'acc-cc',
  });
  push({
    type: 'expense',
    amount: 265000,
    date: daysAgo(5),
    description: 'Langganan Spotify, Netflix & iCloud+',
    merchant: 'Apple / Spotify',
    categoryId: 'cat-lifestyle',
    accountId: 'acc-cc',
  });
  push({
    type: 'expense',
    amount: 185000,
    date: daysAgo(2),
    description: 'Tiket Bioskop IMAX Akhir Pekan',
    merchant: 'Cinema XXI',
    categoryId: 'cat-lifestyle',
    accountId: 'acc-gopay',
  });
  push({
    type: 'expense',
    amount: 890000,
    date: daysAgo(4),
    description: 'Sepatu Lari & Kaos Olahraga',
    merchant: 'Tokopedia Official',
    categoryId: 'cat-shopping',
    accountId: 'acc-cc',
  });
  push({
    type: 'expense',
    amount: 245000,
    date: daysAgo(1),
    description: 'Buku "The Psychology of Money" & Kursus',
    merchant: 'Gramedia',
    categoryId: 'cat-education',
    accountId: 'acc-cash',
  });
  push({
    type: 'transfer',
    amount: 4000000,
    date: daysAgo(5),
    description: 'Setoran Rutin Portofolio Reksa Dana',
    categoryId: 'cat-saving-alloc',
    accountId: 'acc-bca',
    toAccountId: 'acc-bibit',
  });
  push({
    type: 'transfer',
    amount: 1500000,
    date: daysAgo(7),
    description: 'Isi Saldo GoPay untuk Operasional',
    categoryId: 'cat-saving-alloc',
    accountId: 'acc-bca',
    toAccountId: 'acc-gopay',
  });

  return tx.sort((a, b) => b.date.localeCompare(a.date));
}

export function createSeedState(): FinanceState {
  return {
    accounts: [
      {
        id: 'acc-bca',
        name: 'Rekening Utama BCA',
        institution: 'Bank Central Asia',
        type: 'bank',
        initialBalance: 14800000,
        lastFour: '4821',
        color: '#2563EB',
        includeInNetWorth: true,
      },
      {
        id: 'acc-jago',
        name: 'Kantong Operasional Jago',
        institution: 'Bank Jago',
        type: 'bank',
        initialBalance: 6400000,
        lastFour: '9034',
        color: '#0D9488',
        includeInNetWorth: true,
      },
      {
        id: 'acc-gopay',
        name: 'GoPay & QRIS Harian',
        institution: 'GoTo Financial',
        type: 'ewallet',
        initialBalance: 19200000,
        lastFour: '0812',
        color: '#0284C7',
        includeInNetWorth: true,
      },
      {
        id: 'acc-bibit',
        name: 'Portofolio Reksa Dana',
        institution: 'Bibit Investasi',
        type: 'investment',
        initialBalance: 42500000,
        lastFour: 'RDPU',
        color: '#059669',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cash',
        name: 'Dompet Tunai',
        institution: 'Kas Pribadi',
        type: 'cash',
        initialBalance: 1350000,
        color: '#64748B',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cc',
        name: 'Kartu Kredit Mandiri',
        institution: 'Bank Mandiri',
        type: 'credit',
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
      { id: 'bdg-2', categoryId: 'cat-groceries', monthlyLimit: 1800000, alertThreshold: 0.8 },
      { id: 'bdg-3', categoryId: 'cat-transport', monthlyLimit: 900000, alertThreshold: 0.8 },
      { id: 'bdg-4', categoryId: 'cat-shopping', monthlyLimit: 1000000, alertThreshold: 0.8 },
      { id: 'bdg-5', categoryId: 'cat-lifestyle', monthlyLimit: 600000, alertThreshold: 0.8 },
      { id: 'bdg-6', categoryId: 'cat-utilities', monthlyLimit: 1000000, alertThreshold: 0.8 },
    ],
    goals: [
      {
        id: 'goal-1',
        name: 'Dana Darurat 6 Bulan',
        targetAmount: 60000000,
        currentAmount: 46500000,
        deadline: monthsAhead(5, 1),
        icon: 'ShieldCheck',
        color: '#059669',
        notes: 'Likuid di Reksa Dana Pasar Uang & Deposito',
      },
      {
        id: 'goal-2',
        name: 'Liburan Autumn Jepang',
        targetAmount: 28000000,
        currentAmount: 16200000,
        deadline: monthsAhead(8, 15),
        icon: 'AirplaneTilt',
        color: '#0284C7',
        notes: 'Tiket PP, JR Pass, hotel 7 malam',
      },
      {
        id: 'goal-3',
        name: 'Upgrade Workstation Kerja',
        targetAmount: 22000000,
        currentAmount: 14800000,
        deadline: monthsAhead(4, 20),
        icon: 'Desktop',
        color: '#2563EB',
        notes: 'Monitor 4K + laptop produktivitas',
      },
      {
        id: 'goal-4',
        name: 'DP Properti Pertama',
        targetAmount: 150000000,
        currentAmount: 54000000,
        deadline: monthsAhead(24, 1),
        icon: 'Buildings',
        color: '#B45309',
        notes: 'Target investasi jangka menengah',
      },
    ],
    recurring: [
      {
        id: 'rec-1',
        title: 'Gaji Bulanan',
        type: 'income',
        amount: 15500000,
        categoryId: 'cat-salary',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(12),
        active: true,
        autoNote: 'Payroll PT Teknologi Nusantara',
      },
      {
        id: 'rec-2',
        title: 'Sewa Apartemen Green Residence',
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
        title: 'Internet Fiber Biznet',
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
        title: 'Asuransi Kesehatan & Jiwa',
        type: 'expense',
        amount: 850000,
        categoryId: 'cat-health',
        accountId: 'acc-bca',
        frequency: 'monthly',
        nextDueDate: upcomingDay(2),
        active: true,
        autoNote: 'Polis proteksi kesehatan tahunan cicil bulanan',
      },
      {
        id: 'rec-5',
        title: 'Paket Streaming (Spotify + Netflix + iCloud)',
        type: 'expense',
        amount: 265000,
        categoryId: 'cat-lifestyle',
        accountId: 'acc-cc',
        frequency: 'monthly',
        nextDueDate: upcomingDay(9),
        active: true,
      },
      {
        id: 'rec-6',
        title: 'Keanggotaan Gym',
        type: 'expense',
        amount: 450000,
        categoryId: 'cat-health',
        accountId: 'acc-cc',
        frequency: 'monthly',
        nextDueDate: upcomingDay(15),
        active: true,
      },
    ],
    settings: {
      currency: 'IDR',
      colorScheme: 'system',
      privacyMode: false,
      userName: 'Raka',
      monthlyIncomeTarget: 18000000,
    },
  };
}

export function createEmptyState(): FinanceState {
  return {
    accounts: [
      {
        id: 'acc-main-1',
        name: 'Rekening Utama',
        institution: 'Bank Pribadi',
        type: 'bank',
        initialBalance: 0,
        color: '#0F172A',
        includeInNetWorth: true,
      },
      {
        id: 'acc-cash-1',
        name: 'Dompet Tunai',
        institution: 'Kas',
        type: 'cash',
        initialBalance: 0,
        color: '#475569',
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
      userName: 'Pengguna',
      monthlyIncomeTarget: 10000000,
    },
  };
}
