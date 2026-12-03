# Hasil audit lanjutan Madevi

Pekerjaan berangkat dari branch `work` dengan working tree bersih pada SHA `2dcced5915eb3c5851941d7e08ec157e7d322e9f`. Pada awal audit, GitHub menunjuk `work` ke SHA itu dan `main` ke `09c4a1ab73f1b925bd2cc46ad6239fe559189814` (v0.0.0.23). [Commit pilot](https://github.com/Madevi810/Madevi-Site/commit/2dcced5915eb3c5851941d7e08ec157e7d322e9f)

CI `47076563706` lulus pada SHA pilot. Smoke dan Trivy memakai image `sha256:eea510d1ab3347116d6856e2e544a159654d4473e7ee196ae8a926963dc9c86d` yang sama. Pemindaian mencakup HIGH dan CRITICAL yang punya perbaikan. Hasil pemeriksaan untuk commit audit lanjutan dicatat per SHA di GitHub Actions. [CI pilot](https://github.com/Madevi810/Madevi-Site/actions/runs/47076563706), [Actions branch work](https://github.com/Madevi810/Madevi-Site/actions?query=branch%3Awork), [riwayat F0–F1](laporan-f0-f1.md)

## Temuan audit

| Temuan | Status dan perubahan | Bukti yang dapat diperiksa |
| --- | --- | --- |
| Ukuran draf dan revisi | Selesai. Editor dan API menghitung 32.000 karakter JSON isi, 20.000 karakter JSON metadata dan 64.000 byte UTF-8 permintaan. Batas HTTP yang lebih tinggi khusus untuk create dan revisi editorial. | Batas tepat dan lewat satu, emoji, baris baru, kutip, 12 langkah, salinan revisi, serta fokus keyboard. [Kontrak ukuran](../src/lib/editorial-size.ts), [editor](../src/components/admin-content.tsx), [uji regresi](../scripts/qa-editorial-audit.mjs), [API](api.md) |
| K3 Tutorial | Selesai untuk gerbang aplikasi. Kategori Kesehatan & P3K dan topik yang ditandai berisiko memerlukan kondisi berhenti, peringatan sebelum tindakan, rujukan dan konfirmasi pemilik. Migrasi `012_tutorial_safety_review` mengikat persetujuan pada revisi yang diperiksa. | API menolak persetujuan dan publikasi yang kurang syarat. Salinan serta perubahan isi perlu ditinjau ulang. Migrasi diuji dari database kosong dan dengan data lama sintetis. [Aturan Tutorial](../src/lib/tutorial.ts), [transisi](../src/lib/content.ts), [migrasi](../scripts/migrations/012_tutorial_safety_review.up.sql), [tangkapan panel](screenshots/tutorial-editor-k3.png) |
| Status School | Selesai. Pecahan Biasa memakai label latihan formatif, target dan skor latihan. Progres tetap per akun dan revisi. | Respons baca dan data awal halaman hanya memuat pertanyaan dan pilihan dari daftar soal. Hasil sah memuat pembahasan. Regresi memeriksa pemisahan sesi, progres akun, jawaban salah dan perubahan revisi. Kunci seed telah tersedia dalam riwayat Git. [Antarmuka School](../src/components/school.tsx), [uji pilot](../scripts/qa-room-pilots.mjs), [hasil di ponsel](screenshots/school-hasil-kuis.png) |
| Pemulihan foto Shop | Selesai. Pilihan berkas memakai ID unggah yang sama saat hasil sebelumnya belum pasti. Editor menyimpan ID foto setelah unggah dan menyediakan peninjauan revisi terbaru ketika konflik. | Chromium mengulang unggahan yang responsnya terputus, menguji satu objek media, mempertahankan foto saat 409/503, menyimpan ulang, serta memeriksa akses sebelum terbit dan setelah arsip. [Editor Shop](../src/components/admin-shop-product.tsx), [uji browser](../scripts/qa-shop.mjs), [tangkapan pemulihan](screenshots/shop-pemulihan-foto.png) |
| MFA dan transaksi 503 | Selesai. Uji Better Auth memakai akun sintetis melalui antarmuka login biasa. Publikasi, draf dan revisi diuji saat penyimpanan gagal. | Satu kode menghasilkan satu sesi berprivilege. Kode baru diterima setelah store pulih. Enrollment dan pemulihan tetap diuji. API mengembalikan 503 dengan `X-Request-Id` dan membatalkan perubahan data terkait. [Harness integrasi](../scripts/test-db-local.mjs), [hasil F0](laporan-f0-f1.md) |

Materi Tutorial lama dalam repo adalah pilot cadangan folder di kategori Keterampilan Digital. Materi itu memakai berkas latihan dan memuat kondisi berhenti saat drive rusak atau ada permintaan format. Tinjauan repositori menemukan kebutuhan untuk memeriksa data lingkungan tujuan setelah akses diberikan. Di **Ruang Madevi → Tutorial & Problem Solve**, tinjau kategori Kesehatan & P3K dan periksa manual materi lama lintas kategori yang menyangkut keselamatan. Catat slug, revisi terbit, alasan, kesesuaian sumber, serta keputusan Ade untuk mempertahankan, merevisi atau mengarsipkan. [Naskah pilot](../database/seeds/tutorial-cadangan.json), [cara meninjau](admin.md#terbitkan-dan-pulihkan-konten)

## Dua draf lanjutan

- Explore **Mengapa Benda Terapung atau Tenggelam?** memakai kategori Fisika, 794 kata dan tiga sumber yang diperiksa. [Naskah Explore](../database/seeds/explore-gaya-apung.json)
- Tutorial **Tinjau dan Pulihkan Versi Dokumen Latihan di LibreOffice Writer** memakai kategori Keterampilan Digital, tingkat Mudah, dua alat dan lima langkah berdurasi total sembilan menit. Skenario bekerja dengan dokumen ODT yang dibuat sendiri. [Naskah Tutorial](../database/seeds/tutorial-pulihkan-versi-writer.json)

Pengujian kedua draf mencakup simpan, baca ulang, pengajuan, penerbitan terisolasi, filter, hasil kosong, pencarian judul, revisi publik dan penarikan dari pencarian setelah arsip. Identitas dan status BM serta pasangan BV menunggu arsip asli. [Catatan naskah, sumber dan aset](draf-editorial.md)

## Verifikasi lokal

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` dan `npm test` | Lulus. Node.js 24 menjalankan 17 berkas tes menggunakan runner repo. |
| `npm run test:integration` dengan `MADEVI_TEST_BUILD=1`, `MADEVI_VISUAL_CHECK=1` dan `MADEVI_TEST_LOAD=1` | Lulus pada PostgreSQL 18 dan Chromium sintetis. Build Next.js, API, ketujuh ruang, kontrol sesi, migrasi, keyboard dan axe teruji. Editor Tutorial melewati batas byte, memfokuskan pesan, lalu menyimpan dan membuka ulang setelah isian disesuaikan. Beban ringan mencatat 30 permintaan, tiga bersamaan, nol error dan p95 101 ms. |
| `bash scripts/test-db-roles.sh`, `npm run check:ready` dan `npm run ops:ready` | Role web dan skema terverifikasi pada PostgreSQL sintetis. Role migrasi ditolak sebagai role web. Konfigurasi lokal dan laporan worker dispatch serta operasi terverifikasi. Konfigurasi layanan host mengikuti target Ade. |
| `bash scripts/test-encrypted-backup.sh` dan `node scripts/test-docker-rollback.mjs` | Lulus. Backup AES-GCM dipulihkan ke database sintetis terpisah dan checksum cocok. Docker Compose memulihkan image sebelumnya saat probe gagal. |
| `docker build --pull`, smoke dan Trivy 0.69.3 | Lulus pada satu image lokal `sha256:3aca73d88f1e5c8003956c5111406db1108a2eca2b1c7aebf68c792b61fc0c9b`. Smoke menguji proses non-root, filesystem baca-saja, kesiapan skema, konverter dan gerbang Line. Trivy memakai tingkat HIGH/CRITICAL yang punya perbaikan. |
| `npm audit --omit=dev --audit-level=high`, pemeriksaan pola secret dan `git diff --check` | Lulus. Audit dependensi runtime melaporkan nol kerentanan. |
| `npm run screenshots -- --editorial-audit-only` dan `npm run screenshots -- --school-practice-only` | Galeri menampilkan panel K3, batas editor dan pemulihan foto Shop pada desktop, serta skor dan pembahasan School pada ponsel. Adegan berasal dari Next.js dan PostgreSQL sintetis. [Batas editor](screenshots/tutorial-batas-editor.png), [panduan screenshot](screenshot.md) |

Gerbang tahap staging menutup Line dan Services. Uji unit juga memeriksa kebijakan mode produksi. Pengujian menggunakan build dan container lokal, termasuk layanan SMTP loopback. Pemeriksaan dengan perangkat pembaca layar secara manual, data publik lama di host tujuan, serta akses dan operasi pada host tujuan masih terbuka.

## Keputusan Ade

- Tetapkan lingkup Services, harga atau cara memberi penawaran, bentuk serah terima dan retensi berkas. Produk pertama Shop membutuhkan tautan serta informasi afiliasi, foto berizin dan deskripsi. [Services](pilot-services.md), [Shop](pilot-shop.md)
- Pilih lingkup asesmen School dan kebijakan peserta sebelum pemakaian data anak. Pembukaan Line membutuhkan keputusan privasi, moderasi, laporan/banding, dan retensi. [School dan Line](pilot-ruang.md)
- Tentukan visibilitas repo secara tersendiri. Akses situs, pendaftaran staging, origin, penyerahan akun admin, aktivasi provider, dan promosi ke produksi mengikuti pilihan Ade. [Checklist server](../ops/deploy-checklist.md), [aktivasi](aktivasi-default.md), [pergantian layanan](ganti-layanan.md)
