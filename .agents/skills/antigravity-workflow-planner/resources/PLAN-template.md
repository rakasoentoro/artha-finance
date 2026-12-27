# PLAN — <Nama Proyek>

## 1. Ringkasan & Tech Stack
- **Tujuan Aplikasi:** <deskripsi singkat>
- **Status:** <Proyek baru / Lanjutan>
- **Frontend:** <isi sesuai pilihan user>
- **Styling / UI:** <isi sesuai pilihan user>
- **Backend / Database / Auth:** <isi sesuai pilihan user atau "Tidak ada">
- **Target Deploy:** <isi sesuai pilihan user>

## 2. Aturan Kerja Agent (Wajib Diikuti)
1. Kerjakan **hanya fase yang diminta** pada prompt; jangan lanjut ke fase berikutnya tanpa instruksi.
2. Ikuti struktur folder dan tech stack pada dokumen ini. Jangan menambah library besar tanpa persetujuan.
3. Setelah selesai mengerjakan satu fase:
   - Centang item yang sudah selesai menjadi `[x]`.
   - Perbarui bagian **5. Log Status Terakhir** (file apa saja yang diubah, status build/test, dan catatan penting untuk chat berikutnya).
4. Jika menggunakan `/swarm`, setiap agen **wajib** hanya menyentuh path file yang ditugaskan kepadanya.
5. Jangan ubah atau hapus file di luar cakupan fase aktif.

## 3. Peta Struktur
### Halaman / Route
- `<route-1>` — <fungsi singkat>
- `<route-2>` — <fungsi singkat>

### Skema Data / Modul Utama
- `<tabel_atau_modul_1>` — <kolom/tanggung jawab utama + aturan akses/keamanan bila ada>
- `<tabel_atau_modul_2>` — <kolom/tanggung jawab utama + aturan akses/keamanan bila ada>

## 4. Fase Pengerjaan

### Fase 1 — Fondasi & Setup
> Setelan: `Orchestrator Neon (High)` | Mode: `Orchestrator`
- [ ] Setup proyek & konfigurasi dasar (`<file>`)
- [ ] Struktur folder & utilitas inti (`<file>`)
- [ ] Skema database / auth / keamanan (jika relevan) (`<file>`)

### Fase 2 — Fitur Inti
> Setelan: `Orchestrator Neon (High)` | Mode: `Orchestrator`
- [ ] Fitur utama 1 (`<file>`)
- [ ] Fitur utama 2 (`<file>`)
- [ ] Integrasi API / database & validasi error (`<file>`)

### Fase 3 — UI & Modul Independen (Paralel)
> Setelan: `Orchestrator Neon (Medium)` | Mode: `/swarm` *(file wajib terpisah)*
- [ ] Modul/komponen A (`<path-file-A>`)
- [ ] Modul/komponen B (`<path-file-B>`)
- [ ] Modul/komponen C (`<path-file-C>`)

### Fase 4 — Audit & Persiapan Deploy
> Setelan: `Orchestrator Neon (Medium)` | Mode: `Orchestrator`
- [ ] Cek variabel environment (`.env.example` / konfigurasi secrets)
- [ ] Verifikasi proteksi route / autentikasi (jika ada)
- [ ] Perbaiki warning/linter & uji build produksi
- [ ] Siapkan konfigurasi deploy ke `<target deploy>`

## 5. Log Status Terakhir
- **Fase Terakhir Selesai:** Belum dimulai
- **File Terakhir Diubah:** -
- **Status Build/Test:** -
- **Catatan untuk Chat Berikutnya:** Mulai Fase 1 di chat baru dengan `Orchestrator Neon (High)`.
