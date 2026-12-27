---
name: antigravity-workflow-planner
description: Merancang alur kerja pembuatan website/web app di Antigravity secara hemat kuota dan terstruktur. Gunakan skill ini ketika pengguna ingin merencanakan proyek atau fitur web baru (menghasilkan tabel pembagian fase, rekomendasi model Antigravity & Thinking Level, file PLAN.md, dan prompt siap copy-paste per fase), atau ketika pengguna bertanya di tengah proyek model/mode Antigravity mana yang paling pas untuk tugas atau bug tertentu.
---
# Antigravity Workflow Planner

Skill ini membantu pengguna merancang alur kerja pengembangan website/web app di Antigravity yang rapi, hemat kuota, dan jelas pemilihan modelnya.

> **Aturan Utama:** **Jangan pernah mengasumsikan tech stack default** (jangan otomatis memilih Next.js, Tailwind, Supabase, Vercel, dsb.). Selalu tanyakan tech stack & target deploy kepada pengguna jika belum disebutkan (atau baca file proyek jika ini proyek eksisting).

---

## Matriks Pemilihan Model Antigravity

| Jenis Tugas | Model & Thinking Level | Mode Eksekusi | Kapan Dipakai |
| :--- | :--- | :--- | :--- |
| **Blueprint, Struktur Awal & Auth/DB** | `Orchestrator Neon (High)` | `Orchestrator` | Setup proyek, struktur folder, skema database, konfigurasi autentikasi/keamanan |
| **Fitur Inti (Multi-file)** | `Orchestrator Neon (High)` | `Orchestrator` | CRUD utama, integrasi API/database, state management lintas file, refactor sedang |
| **Komponen UI & Halaman Independen** | `Orchestrator Neon (Medium)` | `/swarm` *(paralel)* | Banyak halaman/komponen/test yang **tidak saling bergantung** dan file-nya terpisah |
| **Audit, Build & Persiapan Deploy** | `Orchestrator Neon (Medium)` | `Orchestrator` | Cek `.env`, fix warning/linter, uji build produksi, verifikasi proteksi route |
| **Edit Kecil & Tweaks** | `Model Biasa (Helium / Neon Medium)` | Single Model | Ganti teks/warna, typo, install 1 package, edit ringan 1 file (tanpa overhead Orchestrator) |
| **Arsitektur Sangat Rumit (Jarang)** | `Orchestrator Neon (Extra High)` | `Orchestrator` | Desain awal sangat kompleks atau bug berat sebelum eskalasi ke Carbon |
| **Bug Berat / Mentok (Eskalasi)** | `Orchestrator Carbon (Medium / High)` | `Orchestrator` | **Hanya** jika Neon gagal **2×** pada masalah/error yang sama |

---

## Dua Mode Kerja

### Mode A — Perencanaan Proyek / Fitur Baru

Gunakan mode ini saat pengguna ingin membuat website/web app baru atau merencanakan fitur besar.

1. **Kumpulkan detail minimal (maksimal 3 pertanyaan singkat)** jika informasi belum lengkap:
   - **Tujuan & status proyek:** website/fitur apa yang dibuat, proyek baru dari nol atau melanjutkan proyek eksisting?
   - **Tech stack & target deploy:** bahasa/framework frontend, backend/database/auth (jika ada), styling, dan tempat deploy yang diinginkan? *(Wajib tanyakan; jangan mengasumsikan stack default.)*
   - **Fitur & halaman utama:** apa saja halaman dan fitur inti yang dibutuhkan (misalnya login/role, CRUD, dashboard, chart, form, dsb.)?

   > Jika pengguna sudah menyebutkan sebagian info, tanyakan hanya bagian yang masih kosong. Jika proyek eksisting ada di workspace, cek file konfigurasi proyek terlebih dahulu.

2. **Keluarkan Tabel Pembagian Fase & Rekomendasi Model** yang spesifik untuk proyek pengguna (bukan tabel generik):
   - Kolom wajib: `Fase` | `Fokus Pekerjaan` | `Rekomendasi Model & Thinking Level` | `Mode Eksekusi` | `Aksi Alur`
   - Bagi pengerjaan menjadi **Fase 1–4**:
     - **Fase 1 — Fondasi & Setup:** setup proyek sesuai stack pengguna, struktur folder, skema DB & auth (jika perlu).
     - **Fase 2 — Fitur Inti:** logika utama, CRUD, integrasi API/DB lintas file.
     - **Fase 3 — UI & Modul Independen:** halaman/komponen/chart/styling yang bisa dijalankan paralel dengan `/swarm` (cantumkan pemisahan file yang jelas).
     - **Fase 4 — Audit & Deploy:** test build produksi, cek env var, proteksi route, rapikan warning/linter, persiapan deploy.
   - Sertakan juga baris **Tweaks Ringan** (`Model Biasa`) dan **Eskalasi (Jika Mentok)** (`Orchestrator Carbon`).

3. **Buatkan isi `PLAN.md` spesifik proyek** mengikuti template di [PLAN-template.md](./resources/PLAN-template.md):
   - Isi ringkasan, tech stack **persis pilihan pengguna**, aturan kerja agent, peta route/modul & skema data, checklist `[ ]` per Fase 1–4 lengkap dengan path file eksplisit, serta bagian `Log Status Terakhir`.
   - Jika diminta menulis langsung ke workspace, simpan sebagai `PLAN.md` di root proyek.

4. **Berikan prompt siap copy-paste per fase** (Fase 1 sampai Fase 4):
   - Setiap prompt menginstruksikan agent untuk membaca `PLAN.md`, mengerjakan **satu fase saja**, memperbarui centang `[x]`, dan mencatat progres di `Log Status Terakhir`.
   - Untuk **Fase 3**, berikan prompt `/swarm` yang membagi tugas ke path file yang **100% terpisah dan tidak tumpang tindih**.
   - Ingatkan aturan `git commit` + buka **chat baru** setelah setiap fase selesai.

---

### Mode B — Konsultasi Cepat di Tengah Proyek

Gunakan mode ini saat pengguna bertanya *"pakai model apa nih buat tugas/bug ini?"* di tengah pengerjaan proyek.

1. **Baris pertama:** tulis langsung rekomendasi `Model + Thinking Level + Mode Eksekusi`.
2. **Alasan singkat (1–2 kalimat):** jelaskan kenapa setelan itu paling pas dan hemat kuota.
3. **1 prompt siap pakai:** spesifik menyebut path file dan/atau error yang relevan (bukan prompt luas seperti *"cek semua file"*).
4. **Aturan eskalasi:** ingatkan bahwa jika `Orchestrator Neon (High)` gagal **2×** pada error yang sama, pindah **manual** ke `Orchestrator Carbon (Medium / High)`.

---

## Aturan Hemat Kuota & Larangan (Gotchas)

- **Jangan pernah bilang Neon otomatis naik ke Carbon.** Auto-switching di `Orchestrator` hanya terjadi antara Planner (model pilihan) dan Executor ringan (Helium/Hydrogen). Menaikkan Thinking Level ke `Extra High` hanya menambah budget berpikir Neon — pindah ke Carbon **harus dilakukan manual**.
- **Jangan pakai `/swarm` untuk tugas yang saling bergantung** (misalnya skema DB → API → frontend dikerjakan bareng). `/swarm` hanya untuk tugas independen dengan batas file yang terpisah.
- **Jangan biarkan `High`/`Extra High` menyala terus.** Turunkan manual ke `Medium` begitu arsitektur & logika rumit selesai.
- **1 Fase = 1 Chat Baru + `git commit`.** Ingatkan pengguna menutup/reset chat setelah satu fitur/fase besar selesai dan melakukan `git commit` sebagai pengaman rollback agar terhindar dari *context bloat*.
- **Error spesifik, bukan borongan.** Selalu minta/gunakan potongan error terminal + path file tepat saat debugging.
- **Jangan output tabel generik** jika pengguna sudah memberikan detail proyek, dan **jangan berasumsi tech stack default**.