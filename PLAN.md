# PLAN.md — Redesign Artha (Human-Sense UI, Mascot, Full-Screen AI Scan & Dual Motion)

## Ringkasan & Prinsip Utama
Transformasi UI/UX aplikasi web keuangan keluarga **Artha** agar terasa hangat, ramah, ekspresif (*human-sense*), dan responsif seperti aplikasi mobile native, tanpa merusak logika bisnis atau skema database yang sudah ada (Keluarga Artha, Kas Bersama, Rekening/Dompet, Tagihan Rutin, Anggaran, Target Tabungan, Analitik, Auto-Lock PIN/Biometrik).

- **Stack Aktual Proyek**: Vite 8 + React 19 + TypeScript (~7.1) + **Vanilla CSS** (`src/styles/tokens.css`, `src/styles/global.css`) + **Framer Motion** (`framer-motion`) + `@phosphor-icons/react` + Cloudflare Pages Functions (`functions/api/scan-receipt.ts`) + Cloudflare D1 (`schema.sql`). *(Tanpa Tailwind CSS / Next.js agar konsisten dengan arsitektur eksisting Artha.)*
- **Arah Visual**: Warm organic light canvas (`#F8F7F4`), kartu putih bersih (`#FFFFFF`) dengan sudut lembut (`--radius-3xl` / `24px`) dan soft diffused shadow, aksen hangat (kuning keemasan `#FFC83D`, charcoal ink `#18181B` untuk tombol pill kontras, emerald `#10B981` untuk pemasukan/hemat, coral hangat `#F97316` / `#EF4444` untuk pengeluaran), tipografi rounded ramah (`Nunito` display + `Plus Jakarta Sans` UI + `IBM Plex Mono` angka), serta microcopy bahasa Indonesia yang santai dan manusiawi. Tetap mendukung Dark Mode hangat lembut (`#141413` / `#1E1D1B`) saat toggle tema di Pengaturan diaktifkan.

## Aturan Kerja Agent
1. Kerjakan **hanya** fase yang sedang aktif di prompt. Jangan mengubah file di luar cakupan fase.
2. **Dilarang keras** mengubah skema database (`schema.sql`), autentikasi (`functions/api/auth/**`), fitur Kas Bersama, atau logika Auto-Lock PIN/Biometrik (`AppLockContext`, `AppLockScreen`, `MandatoryPinSetupModal`).
3. Gunakan custom inline SVG + Framer Motion untuk Maskot dan Motion (jangan pakai gambar eksternal yang rawan broken link).
4. Setelah selesai satu fase, jalankan cek build (`npm run build`), lint (`npm run lint`), dan typecheck functions (`npx tsc -p tsconfig.functions.json --noEmit`), centang `[x]` pada tugas terkait, dan perbarui bagian **Log Status Terakhir**.

## Fase Pekerjaan

### Fase 1 — Design System Human-Sense & Maskot Artha [Orchestrator Neon - High]
- [x] Audit struktur folder proyek Artha dan install `framer-motion` (`^15.0.3`).
- [x] Perbarui token warna, font rounded (`Nunito` + `Plus Jakarta Sans` + `IBM Plex Mono`), soft diffused shadow, radius `--radius-3xl` (`24px`), dan dukungan Dark Mode hangat di `index.html`, `src/styles/tokens.css`, dan `src/styles/global.css`.
- [x] Buat komponen Maskot Artha custom SVG (`src/components/mascot/ArthaMascot.tsx`) — karakter dompet/celengan lucu bernuansa hangat dengan 4 ekspresi/state animasi (`idle`, `happy_income`, `chill_expense`, `scanning`) + variasi mini-avatar `CategoryMascotAvatar` untuk kategori transaksi.
- [x] Perbarui Bottom Navigation Bar di `src/App.tsx` menjadi floating soft pill dengan tombol **Scan Nota** menonjol (lingkaran kuning) tepat di tengah dan bungkus root app dengan `<MotionConfig reducedMotion="user">`.

### Fase 2 — Full-Screen AI Scan Nota & Tinjau Struk [Orchestrator Neon - High]
- [ ] Ganti modal Scan Nota lama (`src/components/ReceiptScannerModal.tsx`) dengan halaman/overlay full-screen (`fixed inset-0 h-[100dvh]`) dengan live camera feed (`facingMode: "environment"`), tombol Back, toggle Flash (jika didukung browser), 4 sudut framing putih, tombol shutter kuning besar di tengah bawah, dan tombol Galeri di kanan bawah.
- [ ] Tambahkan state **Memindai Struk**: foto struk terkunci di dalam bingkai sudut + animasi garis laser vertikal menyapu struk + pill mengambang `"Memindai struk..."`.
- [ ] Tingkatkan endpoint/service OCR (`functions/api/scan-receipt.ts`, `src/utils/receiptParser.ts`) agar mengekstrak terstruktur: `merchant_name` (nama toko persis dari header struk, misal "CW Coffee Hijas", "Indomaret", "Alfamidi"), `total_amount`, `date`, `discount_voucher` (opsional), `category_suggestion`, dan array `items` (nama item, qty, harga).
- [ ] Buat tampilan **Tinjau Struk** dengan confetti ringan saat OCR selesai, total nominal besar yang bisa diedit, badge verifikasi rincian, thumbnail foto struk (bisa diperbesar/foto ulang), field Nama Toko/Merchant, chip pilihan Kategori & Dompet horizontal, daftar Rincian Item, dan kontrol interaktif **"Geser untuk simpan"** (slide-to-confirm pill).

### Fase 3 — Dual Celebration Motion (Pengeluaran vs. Pemasukan) [Orchestrator Neon - Medium]
- [ ] Buat komponen `src/components/motion/TransactionSuccessOverlay.tsx` (full-screen overlay, bisa ditutup dengan tap di mana saja atau auto-close setelah ~3.5 detik).
- [ ] **Motion Pemasukan (Income)**: Latar radial emerald-gold hangat, animasi koin & cahaya melesat masuk ke dalam Maskot Artha, maskot melompat (spring squash & stretch) dengan mata berbinar (`✨`), hujan konfeti emas/hijau, teks `"Pemasukan Masuk!"`, nominal `+Rp ...`, dan sumber/rekening.
- [ ] **Motion Pengeluaran (Expense)**: Latar radial warm sunset/amber-teal lembut (berbeda total dari pemasukan), animasi struk/koin melayang keluar dengan efek hembusan ringan & stempel centang rapi, maskot berekspresi lega/senyum manis sambil melambaikan tangan, partikel lembut, teks `"Pengeluaran Tercatat!"`, nominal `-Rp ...`, dan Nama Toko + Rekening.
- [ ] Hubungkan `TransactionSuccessOverlay` ke alur simpan **Scan Nota** DAN form **Catat Transaksi** manual (`src/components/TransactionModal.tsx`, keduanya memicu motion sesuai tipe `income` atau `expense`). Tambahkan efek suara lembut opsional via Web Audio API (tanpa file audio eksternal, hormati silent/mute).

### Fase 4 — Redesign Halaman Utama Artha (Paralel via `/swarm`) [Orchestrator Neon - Medium]
- [ ] **Agent A (Beranda)**: Redesign `src/pages/OverviewPage.tsx` dengan sapaan hangat, Hero Card Saldo + Maskot Artha, quick actions berikon karakter, banner streak catatan harian hangat, ringkasan pengeluaran bulan ini, dan transaksi terakhir.
- [ ] **Agent B (Transaksi)**: Redesign halaman `src/pages/TransactionsPage.tsx` dengan grouping harian rapi, avatar kategori ramah (`CategoryMascotAvatar`), badge `Scan OCR` untuk transaksi dari struk, filter pill bersih, dan visual pemasukan vs pengeluaran yang kontras namun lembut.
- [ ] **Agent C (Analitik & Anggaran)**: Redesign halaman `src/pages/AnalyticsPage.tsx` & `src/pages/BudgetsPage.tsx` dengan narasi insight manusiawi (misal *"Beneran hemat"*, *"Hari terboros"*, *"Ke mana uangnya pergi"*), progress bar santai, dan maskot pendamping.
- [ ] **Agent D (Rekening & Tagihan)**: Redesign halaman `src/pages/AccountsPage.tsx` serta `src/pages/RecurringPage.tsx` agar mengikuti kartu `--radius-3xl`, spacing lega, dan hirarki visual yang seragam.

### Fase 5 — Audit, Uji Mobile & Build [Orchestrator Neon - Medium]
- [ ] Pastikan viewport kamera (`100dvh`, `safe-area-inset`) rapi di browser HP/tablet tanpa scroll bocor.
- [ ] Verifikasi semua fitur lama (Kas Bersama, Kode Sambung Pasangan, Tagihan, Export CSV/Sheets, Auto-Lock PIN) tetap berfungsi 100%.
- [ ] Jalankan `npm run build` dan `npm run lint` dan pastikan nol error TypeScript/lint.

## Log Status Terakhir
- **Fase Terakhir Selesai**: **Fase 1 — Design System Human-Sense & Maskot Artha**
- **File Dibuat/Diubah**:
  - `package.json`, `package-lock.json` — menambahkan `framer-motion` (`^15.0.3`).
  - `index.html` — menambahkan Google Font `Nunito` (`600;700;800`) dan memperbarui `<meta name="theme-color">` ke `#F8F7F4` (light) / `#141413` (dark).
  - `src/styles/tokens.css` — token Human-Sense warm organic light & soft dark palette, `--font-display`, `--shadow-float`, `--radius-3xl` (`24px`), serta dukungan penuh `color-scheme` & `light-dark()` + fallback.
  - `src/styles/global.css` — tipografi rounded dengan `text-wrap: balance`, tombol pill, kartu `rounded-3xl` soft diffused shadow, `.btn-gold` berbasis token, serta floating soft pill `.mobile-bottom-nav` dengan tombol tengah **Scan Nota** menonjol dan safe-area padding (`scroll-padding-bottom`, `.content-container`, `.toast-stack`).
  - `src/components/mascot/ArthaMascot.tsx` — komponen custom SVG `ArthaMascot` (4 state animasi: `idle`, `happy_income`, `chill_expense`, `scanning`, unik `useId()`, menghormati `useReducedMotion()`) + `CategoryMascotAvatar` untuk mini-avatar kategori.
  - `src/App.tsx` — membungkus root app dengan `<MotionConfig reducedMotion="user">`, menampilkan `<ArthaMascot />` pada brand lockup sidebar, dan memperbarui bottom navigation bar mobile menjadi floating soft pill (`Beranda`, `Transaksi`, `Scan` tengah kuning, `Rekening`, `Profil`).
  - `PLAN.md` — disesuaikan dengan stack asli Artha (Vite + React 19 + Vanilla CSS + Framer Motion + Cloudflare Pages Functions).
- **Status Build & Lint**:
  - `npm run build` (`tsc -b && vite build`): **Lulus (0 error)** — built in `1.68s` (`dist/assets/index-BFijjNH3.css` `49.83 kB`, `dist/assets/src-ByUVzwkZ.js` `17.20 kB`, `dist/assets/index-DeYrk0LY.js` `1,041.36 kB`, dengan catatan advisory ukuran chunk >500 kB eksisting).
  - `npm run lint` (`oxlint`): **Lulus (0 error)** — 9 warning pre-existing di file lama; file baru `ArthaMascot.tsx` **0 error & 0 warning**.
  - `npx tsc -p tsconfig.functions.json --noEmit`: **Lulus (0 error)**.
- **Langkah Berikutnya**: Lanjut ke **Fase 2 — Full-Screen AI Scan Nota & Tinjau Struk** (`ReceiptScannerModal.tsx`, `functions/api/scan-receipt.ts`, `src/utils/receiptParser.ts`).
