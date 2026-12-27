# Artha — Aplikasi Keuangan Keluarga & Pribadi Modern Minimalis

**Artha** adalah aplikasi manajemen keuangan keluarga & pribadi dengan pendekatan desain *Swiss Minimalism*—bersih, presisi, responsif, mendukung **sumber dana dari beberapa anggota keluarga dalam satu pembukuan terpadu**, serta siap dideploy ke **Cloudflare Pages + Cloudflare D1 + Cloudflare Access** (terkunci khusus email keluarga via OTP gratis hingga 50 pengguna).

## Fitur Utama

- **Pembukuan Keluarga Terpadu dengan Multi-Sumber Dana**
  - Kelola banyak dompet milik masing-masing anggota keluarga (mis. *Rekening Ayah*, *Kantong Ibu*, *E-Wallet*, *Kas Bersama Keluarga*) dalam **satu pembukuan pemasukan & pengeluaran gabungan**.
  - Pantau total kekayaan keluarga sekaligus kontribusi pemasukan, pengeluaran, dan saldo masing-masing anggota.
- **Ringkasan Eksekutif (Overview)**
  - 4 kartu KPI terpadu (*Total Kekayaan Keluarga*, *Pemasukan Gabungan*, *Pengeluaran Gabungan*, *Rasio Tabungan*), panel *Sumber Dana Anggota*, grafik arus kas 6 bulan, donat distribusi pengeluaran interaktif, pantauan anggaran, tagihan terdekat, serta **Mode Privasi Saldo** 1 klik.
- **Buku Besar Transaksi (Transactions Ledger)**
  - CRUD lengkap **Pemasukan**, **Pengeluaran**, dan **Transfer antar Sumber** dengan sinkronisasi saldo otomatis, filter berdasarkan **Anggota Keluarga**, tipe, dompet, kategori, dan bulan, pengurutan kolom, *Undo* hapus, ekspor CSV, serta pintasan keyboard `N`.
- **Dompet & Rekening, Anggaran Bulanan, Target Tabungan, Tagihan Rutin & Analitik**
  - Lengkap dengan *Batas Aman Harian*, kalkulator setoran bulanan target, pencatatan tagihan rutin 1 klik, serta **Skor Kesehatan Finansial Keluarga (0–100)** dan rincian kontribusi per anggota.
- **Sinkronisasi Cloud & Akses Khusus Keluarga (Cloudflare Pages + D1 + Access)**
  - Endpoint Cloudflare Pages Functions (`/api/me`, `/api/state`) menggunakan database serverless **Cloudflare D1** agar seluruh anggota keluarga melihat data terbaru di HP maupun laptop secara bersamaan.
  - Membaca header `Cf-Access-Authenticated-User-Email` dari **Cloudflare Access** secara otomatis untuk mengenali anggota keluarga yang masuk.

## Deploy Gratis ke Cloudflare Pages + Cloudflare Access (Khusus Keluarga)

1. **Buat Database Cloudflare D1 & Jalankan Skema**
   ```bash
   npx wrangler d1 create artha-family-db
   # Salin database_id ke wrangler.toml
   npx wrangler d1 execute artha-family-db --remote --file=./schema.sql
   ```
2. **Deploy ke Cloudflare Pages**
   ```bash
   npm install
   npm run build
   npx wrangler pages deploy dist --project-name artha-finance
   ```
   *(Atau hubungkan repositori GitHub ini di Cloudflare Dashboard → Workers & Pages → Create → Pages, Build command: `npm run build`, Output directory: `dist`, lalu tambahkan D1 binding `DB` → `artha-family-db`.)*
3. **Kunci URL Khusus Email Keluarga via Cloudflare Access (Zero Trust)**
   - Buka **Cloudflare Zero Trust → Access → Applications → Add an application → Self-hosted**.
   - Masukkan domain Pages Anda (mis. `artha-finance.pages.dev`).
   - Buat Policy **Allow** dengan aturan **Emails** berisi daftar alamat email anggota keluarga Anda (login menggunakan **One-time PIN / OTP ke email** — gratis hingga 50 pengguna tanpa kartu kredit).

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```
