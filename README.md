# Artha — Aplikasi Keuangan Keluarga & Pribadi Modern Minimalis

**Artha** adalah aplikasi manajemen keuangan keluarga & pribadi dengan pendekatan desain *Swiss Minimalism*—bersih, presisi, responsif, mendukung **sumber dana dari beberapa anggota keluarga dalam satu pembukuan terpadu**, serta dideploy ke **Cloudflare Pages + Cloudflare D1** dengan keamanan **PIN Keluarga 6 digit + Passkey Sidik Jari / Face ID (WebAuthn)** dan sesi aktif **90 hari**.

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
- **Sinkronisasi Cloud & Akses Praktis Khusus Keluarga (Cloudflare Pages + D1)**
  - Endpoint Cloudflare Pages Functions (`/api/me`, `/api/state`, `/api/auth/*`) menggunakan database serverless **Cloudflare D1** agar seluruh anggota keluarga melihat data terbaru di HP maupun laptop secara bersamaan.
  - **PIN Keluarga 6 Digit (PBKDF2-SHA256 100.000 iterasi + proteksi brute-force)** diatur langsung pada pembukaan pertama tanpa PIN bawaan di kode sumber.
  - **Passkey Sidik Jari / Face ID (WebAuthn)**: setelah masuk pertama kali dengan PIN, setiap anggota keluarga dapat mendaftarkan biometrik perangkatnya agar masuk selanjutnya cukup 1 sentuhan.
  - **Sesi 90 Hari**: cookie `HttpOnly; Secure; SameSite=Lax` bertanda tangan HMAC-SHA256 menjaga perangkat keluarga tetap masuk tanpa perlu OTP berulang, dan seluruh data `/api/state` otomatis terkunci (`HTTP 401`) bila belum terautentikasi.

## Deploy Gratis ke Cloudflare Pages + D1 (Khusus Keluarga)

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
   npx wrangler pages deploy dist --project-name artha-finance --branch main
   ```
   *(Pastikan binding D1 `DB` → `artha-family-db` dan compatibility flag `nodejs_compat` aktif di Cloudflare Pages.)*
3. **Atur PIN Keluarga & Aktifkan Sidik Jari / Face ID**
   - Buka URL live aplikasi untuk pertama kali dan buat **PIN Keluarga 6 digit** rahasia.
   - Setelah masuk, aktifkan **Sidik Jari / Face ID (Passkey)** lewat banner atau menu **Pengaturan → Keamanan, PIN & Sidik Jari** di tiap perangkat anggota keluarga.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```
