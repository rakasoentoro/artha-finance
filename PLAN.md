# PLAN — Artha Finance (Pembukuan Keluarga & Pribadi)

## 1. Ringkasan & Tech Stack
- **Tujuan Aplikasi:** Aplikasi manajemen keuangan pribadi & keluarga terpadu dengan pendekatan desain *Swiss Minimalism* — mendukung sumber dana multi-anggota keluarga dalam satu buku besar, analitik arus kas, anggaran bulanan, target tabungan, tagihan rutin, sinkronisasi cloud real-time, serta akses privat khusus keluarga via PIN 6 digit & Passkey (Sidik Jari / Face ID).
- **Status:** Proyek lanjutan (v1.0 **sudah live** di `https://artha-finance.pages.dev`, siap untuk iterasi pengembangan v1.1+)
- **Frontend:** React 19.3 + TypeScript ~7.1 + Vite 8.4 (SPA)
- **Styling / UI:** Vanilla CSS (`src/styles/tokens.css`, `src/styles/global.css`), `@phosphor-icons/react`, design system UI/UX Pro Max (`design-system/artha/MASTER.md`)
- **Backend / Database / Auth:** Cloudflare Pages Functions (`functions/`), Cloudflare D1 (`artha-family-db`, binding `DB`, flag `nodejs_compat`), autentikasi PIN Keluarga 6 digit (PBKDF2-SHA256 100.000 iterasi + proteksi brute-force), WebAuthn Passkey (`@simplewebauthn/server` v14 + `webauthn-polyfills`), sesi cookie `artha_session` 90 hari (`HttpOnly; Secure; SameSite=Lax`, HMAC-SHA256)
- **Target Deploy:** Cloudflare Pages (`https://artha-finance.pages.dev`) & GitHub (`rakasoentoro/artha-finance`, branch `main`)

## 2. Aturan Kerja Agent (Wajib Diikuti)
1. Kerjakan **hanya fase yang diminta** pada prompt; jangan lanjut ke fase berikutnya tanpa instruksi.
2. Ikuti struktur folder dan tech stack pada dokumen ini (Vanilla CSS tanpa TailwindCSS, Cloudflare Pages + D1 tanpa Google Cloud). Jangan menambah library besar tanpa persetujuan.
3. Setelah selesai mengerjakan satu fase:
   - Centang item yang sudah selesai menjadi `[x]`.
   - Perbarui bagian **5. Log Status Terakhir** (file apa saja yang diubah, status build/test, dan catatan penting untuk chat berikutnya).
4. Jika menggunakan `/swarm`, setiap agen **wajib** hanya menyentuh path file yang ditugaskan kepadanya.
5. Jangan ubah atau hapus file di luar cakupan fase aktif, dan jangan pernah melemahkan validasi `verifySession()` di `functions/api/state.ts` maupun mencetak secret/token ke log atau repo.

## 3. Peta Struktur

### Halaman / Modul UI (`src/`)
- `Overview` (`src/pages/OverviewPage.tsx`) — 4 KPI terpadu, panel *Sumber Dana Anggota*, grafik arus kas 6 bulan (`CashflowChart.tsx`), donat pengeluaran (`CategoryDonut.tsx`), pantauan anggaran, tagihan terdekat, & mode privasi saldo
- `Transactions` (`src/pages/TransactionsPage.tsx`) — Buku besar CRUD Pemasukan/Pengeluaran/Transfer, filter anggota/tipe/dompet/kategori/bulan, sort, Undo hapus, ekspor CSV, modal transaksi (`TransactionModal.tsx`)
- `Accounts` (`src/pages/AccountsPage.tsx`) — Kelola dompet/rekening per anggota keluarga & kas bersama dengan badge kepemilikan
- `Budgets` (`src/pages/BudgetsPage.tsx`) — Anggaran bulanan per kategori & kalkulasi *Batas Aman Harian*
- `Goals` (`src/pages/GoalsPage.tsx`) — Target tabungan keluarga + kalkulator setoran bulanan
- `Recurring` (`src/pages/RecurringPage.tsx`) — Jadwal tagihan rutin & pencatatan bayar 1 klik
- `Analytics` (`src/pages/AnalyticsPage.tsx`) — Skor Kesehatan Finansial (0–100), tren bulanan, & kontribusi per anggota
- `Settings` (`src/pages/SettingsPage.tsx`) — Kelola anggota keluarga, tema terang/gelap, backup/restore JSON, serta **Keamanan, PIN 6 Digit & Passkey Sidik Jari / Face ID**
- `Auth Gate` (`src/components/FamilyAuthGate.tsx`) — Setup PIN pertama kali, login 1 sentuhan Passkey, & login PIN 6 digit

### Endpoint API (`functions/`)
- `GET /api/me` (`functions/api/me.ts`) — Status cloud sync, status PIN, status sesi, & daftar passkey (fail-closed: nol data keluarga sebelum login)
- `GET / PUT /api/state` (`functions/api/state.ts`) — Baca & simpan state buku besar keluarga ke D1 (wajib cookie sesi valid, `401` bila belum login)
- `POST /api/auth/setup-pin`, `login-pin`, `change-pin`, `logout` (`functions/api/auth/*.ts`) — Siklus hidup PIN 6 digit & cookie sesi 90 hari
- `POST /api/auth/passkey/register-options`, `register-verify`, `login-options`, `login-verify`, `delete` (`functions/api/auth/passkey/*.ts`) — Pendaftaran, login discoverable, & pencabutan WebAuthn Passkey

### Skema Data D1 (`schema.sql`)
- `family_ledger` — `id`, `state_json`, `version`, `updated_by`, `updated_at` (buku besar terpadu keluarga; hanya diakses dengan sesi terautentikasi)
- `family_auth_config` — `id`, `pin_hash`, `pin_salt`, `session_secret`, `updated_at` (hash PBKDF2-SHA256 PIN & secret penandatangan HMAC sesi)
- `auth_challenges` — `challenge`, `type`, `member_id`, `member_name`, `expected_uv`, `expires_at` (challenge WebAuthn sekali pakai TTL 5 menit)
- `passkey_credentials` — `id`, `member_id`, `member_name`, `credential_public_key`, `device_name`, `transports`, `counter`, `registered_at`, `last_used_at` (kredensial Passkey tiap perangkat anggota)
- `login_attempts` — `ip_key`, `failed_count`, `locked_until` (proteksi anti brute-force PIN: kunci 15 menit setelah 6× gagal)

## 4. Fase Pengerjaan

### Baseline v1.0 (Selesai — Live di Production)
- [x] Inisialisasi design system UI/UX Pro Max (`design-system/artha/MASTER.md`, `.agents/skills/`) & scaffold Vite + React + TypeScript (`package.json`, `src/styles/tokens.css`, `src/styles/global.css`)
- [x] State management & buku besar multi-anggota keluarga (`src/types/finance.ts`, `src/data/seedData.ts`, `src/context/FinanceContext.tsx`, `src/utils/format.ts`)
- [x] 8 halaman lengkap & komponen UI (`src/App.tsx`, `src/pages/*.tsx`, `src/components/*.tsx`)
- [x] Cloudflare Pages Functions + D1 + Autentikasi PIN Keluarga 6 digit, WebAuthn Passkey, & sesi 90 hari (`schema.sql`, `wrangler.toml`, `functions/lib/auth.ts`, `functions/api/**`, `src/utils/passkey.ts`, `src/components/FamilyAuthGate.tsx`)
- [x] Deploy live ke `https://artha-finance.pages.dev` & push ke GitHub `main`

---

### Iterasi v1.1 — Polish, PWA Installable & Fitur Lanjutan Keluarga

#### Fase 1 — Fondasi Kualitas Kode & Konfigurasi PWA
> Setelan: `Orchestrator Neon (High)` | Mode: `Orchestrator`
- [ ] Pisahkan helper non-komponen & rapikan 4 warning `oxlint` (`src/context/FinanceContext.tsx`, `src/components/IconResolver.tsx`) agar `npm run lint` bersih **0 error & 0 warning**
- [ ] Terapkan *route/page lazy code-splitting* di `src/App.tsx` (hilangkan warning Vite chunk >500 kB)
- [ ] Tambahkan manifest PWA & ikon aplikasi agar bisa di-*Add to Home Screen* di Android/iOS seperti aplikasi native (`public/manifest.webmanifest`, `public/icons/`, `index.html`)

#### Fase 2 — Sinkronisasi Konflik & Riwayat Aktivitas Keluarga
> Setelan: `Orchestrator Neon (High)` | Mode: `Orchestrator`
- [ ] Optimistic locking / cek `version` pada `PUT /api/state` agar edit bersamaan dari 2 HP anggota keluarga tidak saling menimpa (`functions/api/state.ts`, `src/context/FinanceContext.tsx`)
- [ ] Tambahkan log riwayat perubahan singkat (`updated_by`, aksi, timestamp) dan indikator *Terakhir disinkronkan oleh ...* di topbar (`src/types/finance.ts`, `src/context/FinanceContext.tsx`, `src/App.tsx`)
- [ ] Fitur pencarian cepat transaksi lintas bulan & filter rentang tanggal kustom (`src/pages/TransactionsPage.tsx`)

#### Fase 3 — Modul UI Independen & Utilitas Laporan (Paralel)
> Setelan: `Orchestrator Neon (Medium)` | Mode: `/swarm` *(file wajib terpisah)*
- [ ] **Agen A — Ekspor Laporan Bulanan Cetak/PDF:** tombol & tampilan cetak ringkasan laporan keuangan keluarga bulanan (`src/utils/monthlyReport.ts`, `src/styles/print.css`)
- [ ] **Agen B — Quick-Add Transaksi Mobile (FAB & Preset Cepat):** komponen input cepat transaksi harian di layar HP (`src/components/QuickAddSheet.tsx`)
- [ ] **Agen C — Automated Unit Tests Logika Finansial & Format:** tes unit untuk kalkulasi saldo, rasio tabungan, normalisasi state, & format Rupiah (`src/utils/__tests__/financeLogic.test.ts`, `package.json` hanya script test jika disetujui)

#### Fase 4 — Audit Keamanan, Verifikasi Build & Deploy v1.1
> Setelan: `Orchestrator Neon (Medium)` | Mode: `Orchestrator`
- [ ] Verifikasi ulang proteksi endpoint fail-closed (`GET/PUT /api/state` & `POST /api/auth/passkey/register-options` tetap `HTTP 401` tanpa sesi)
- [ ] Jalankan `npm run build`, `npm run lint`, dan strict `tsc` untuk `functions/**` hingga **0 error & 0 warning**
- [ ] Uji responsivitas Desktop (1440px) & Mobile (375px) mode terang & gelap + cek manifest PWA
- [ ] Deploy produksi ke Cloudflare Pages (`wrangler pages deploy dist --project-name=artha-finance --branch=main`) & `git commit` + `git push origin main`

## 5. Log Status Terakhir
- **Fase Terakhir Selesai:** Baseline v1.0 (Live Production) + integrasi `antigravity-workflow-planner` & pembuatan `PLAN.md`
- **File Terakhir Diubah:** `PLAN.md`, `.agents/skills/antigravity-workflow-planner/SKILL.md`, `.agents/skills/antigravity-workflow-planner/resources/PLAN-template.md`
- **Status Build/Test:** `npm run build` lulus (`dist/assets/index-CanWRsaH.js` 629.72 kB — ada catatan warning chunk >500 kB), `npm run lint` lulus (0 error, 4 warning), `tsc` strict `functions/**` lulus (0 error), endpoint live `/api/me` & `/api/state` terverifikasi `200`/`401`
- **Catatan untuk Chat Berikutnya:** Saat ingin lanjut ke pengembangan v1.1, buka **chat baru** dengan `Orchestrator Neon (High)` dan jalankan prompt **Fase 1** agar bersih dari *context bloat*. Untuk perubahan teks/warna/tweak kecil 1 file, cukup pakai `Model Biasa (Helium / Neon Medium)`.
