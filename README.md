# Artha — Aplikasi Keuangan Pribadi Modern & Minimalis

**Artha** adalah aplikasi manajemen keuangan pribadi berbasis web dengan pendekatan desain *Swiss Minimalism*—bersih, presisi, responsif, serta mendukung mode terang dan gelap otomatis sesuai preferensi sistem.

## Fitur Utama

- **Ringkasan Eksekutif (Overview)**
  - Metrik utama secara real-time: **Kekayaan Bersih (Net Worth)**, **Pemasukan**, **Pengeluaran**, dan **Rasio Tabungan** lengkap dengan perbandingan antar periode.
  - Grafik **Arus Kas 6 Bulan Terakhir** (pemasukan, pengeluaran, dan garis tren surplus bersih) dengan interaksi hover & fokus keyboard.
  - **Distribusi Pengeluaran** interaktif per kategori dengan kemampuan klik langsung menuju daftar transaksi terkait.
  - **Mode Privasi Saldo** (1 klik menyamarkan seluruh angka nominal).
- **Buku Besar Transaksi (Transactions Ledger)**
  - Pencatatan lengkap **Pemasukan**, **Pengeluaran**, dan **Transfer antar Dompet** dengan sinkronisasi saldo otomatis.
  - Pencarian real-time, filter berlapis (tipe, dompet, kategori, bulan), pengurutan kolom (`aria-sort`), serta tombol **Urungkan (Undo)** saat menghapus transaksi.
  - Tabel responsif berbasis CSS `@container` yang otomatis berubah menjadi tampilan kartu rapi pada layar ponsel.
  - Pintasan keyboard **`N`** untuk membuka form transaksi baru secara instan.
- **Dompet & Rekening (Wallets & Accounts)**
  - Dukungan multi-akun: Rekening Bank, E-Wallet, Investasi & Tabungan, Tunai, serta Kartu Kredit (dengan pemantau rasio penggunaan limit).
  - Visualisasi komposisi aset vs kewajiban serta penyesuaian saldo aktual.
- **Anggaran Bulanan (Budgets)**
  - Pemantauan batas pengeluaran bulanan per kategori dengan indikator status (`Aman`, `Waspada`, `Melebihi Batas`) dan kalkulasi otomatis **Batas Aman Harian**.
- **Target Tabungan (Savings Goals)**
  - Pantau dana darurat, liburan, hingga DP properti dengan kalkulator rekomendasi setoran bulanan otomatis dan fitur **Setor Dana** langsung dari dompet.
- **Tagihan & Transaksi Rutin (Recurring Bills)**
  - Kelola tagihan bulanan/mingguan/tahunan dengan lencana pengingat jatuh tempo dan pencatatan 1 klik yang otomatis memajukan jadwal berikutnya.
- **Analitik & Kesehatan Finansial (Analytics)**
  - **Skor Kesehatan Finansial (0–100)** yang dihitung dari Rasio Tabungan, Kepatuhan Anggaran, Cadangan Likuiditas, dan Rasio Utang disertai wawasan praktis.
  - Analisis pola pengeluaran berdasarkan hari (Senin–Minggu), peringkat kategori, dan 5 pengeluaran terbesar.
- **Pengaturan & Portabilitas Data (Settings)**
  - Pilihan tema **Sistem / Terang / Gelap** (`color-scheme: light dark` & `light-dark()`), pilihan mata uang (`IDR`, `USD`, `SGD`, `EUR`), pembuatan kategori kustom, serta **Ekspor/Impor JSON Backup** dan **Ekspor CSV**.

## Teknologi

- **React 19 + TypeScript + Vite**
- **Vanilla CSS** (Design Tokens, `light-dark()`, `@container` queries, native `<dialog closedby="any">`, `:user-invalid`)
- **Phosphor Icons** (`@phosphor-icons/react`)
- **UI/UX Pro Max** design system (`.agents/skills/ui-ux-pro-max` & `design-system/artha/MASTER.md`)

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Untuk build produksi:

```bash
npm run build
npm run preview
```
