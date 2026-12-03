# Dokumentasi Madevi

Untuk langsung menyiapkan layanan sesuai stack yang didukung, mulai dari [aktivasi default](aktivasi-default.md) dan [spesifikasi default](spesifikasi-default.md). Panduan [penyerahan kepemilikan](penyerahan.md) tersedia apabila proyek dialihkan.

Ikuti urutan ini dari memahami aplikasi sampai menyiapkan operasi. Panduan layanan dapat dibaca dan disiapkan saat aplikasi masih lokal.

| Urutan | Bacaan | Hasil yang dituju |
| --- | --- | --- |
| A. Pahami Madevi | [README](../README.md) dan [fundamental proyek](fundamental.md) | Kenali tujuh ruang, fungsi yang tersedia, struktur kode, dan prioritas. |
| B. Jalankan lokal | [Panduan lokal](lokal.md) | Komputer, database uji, migrasi, akun demo dan pemeriksaan dasar siap. |
| C. Kenali kebutuhan | [Spesifikasi default](spesifikasi-default.md) dan [persiapan online](online.md#yang-perlu-disediakan) | Ketahui layanan wajib, fitur opsional, dan pekerjaan yang dapat menunggu. |
| D. Tinjau pilihan penyedia | [Perbandingan dua jalur](online.md#dua-jalur) | Tentukan pilihan sementara, tanggung jawab, batas dan anggaran. |
| E. Siapkan layanan | [Langkah tiap layanan](siapkan-layanan.md) | Dapatkan URI, origin, TLS, serta pengaturan email dan Google bila dibutuhkan. |
| F. Hubungkan dan uji | [Environment dan migrasi](online.md#2-isi-environment-dari-sumber-yang-tepat) serta [uji admin dan alur](online.md#5-buat-admin-dan-uji-alur) | Cocokkan nilai, jalankan migrasi, dan coba alur dari lingkungan tujuan. |
| G. Jalankan online | [Jalankan dan periksa aplikasi](online.md#4-jalankan-aplikasi-dan-periksa-layanan) serta [checklist](../ops/deploy-checklist.md) | Verifikasi sebelum dan sesudah aktivasi staging, lalu nilai kesiapan produksi. |
| H. Pelihara dan pindah | [Operasional](operasional.md) dan [Jika Saya Mengganti Layanan atau API](ganti-layanan.md) | Siapkan backup, restore, monitoring, pergantian provider dan rollback. |

## Keamanan

Baca [model akses dan prosedur pemulihan](keamanan.md) dan [hasil pengujian keamanan](laporan-keamanan.md).

[Laporan F0 dan F1](laporan-f0-f1.md) memuat bukti image, TOTP, transaksi konten, dan pilot Explore.

[Laporan audit lanjutan](laporan-audit-lanjutan.md) memuat hasil perbaikan, bukti per temuan dan status penyerahan. [Dua draf editorial](draf-editorial.md) memuat sumber, naskah dan langkah input panel.

## Rujukan lain

- [Panduan panel admin dan alur kerja](admin.md), [operasi dan pemulihan admin](operasi-admin.md) serta [backup dan pemulihan](../ops/backup-restore.md).
- [Pilot Tutorial, Tools, School, dan Line](pilot-ruang.md), [pilot Services](pilot-services.md), serta [katalog Madevi Shop](pilot-shop.md).
- [Rujukan API](api.md), [timer dan alarm host](../ops/systemd/README.md), dan [laporan penguatan operasi](laporan-operasi.md).
- [Cara memperbarui screenshot](screenshot.md), [pemetaan arsip Pondasi](referensi-pondasi.md) dan [prioritas pengembangan](lanjutan.md).
- [Laporan penyempurnaan admin](laporan-penyempurnaan-admin.md), [laporan fondasi admin](laporan-fondasi-admin.md), [laporan kesiapan default](laporan-kesiapan.md), [laporan screenshot dan dokumentasi](laporan-lanjutan.md), [laporan penataan sebelumnya](laporan-penataan.md), [bukti lokal v17](../ops/verification-v17.md) dan [CHANGELOG](../CHANGELOG.md).
- [Demo terbatas](../ops/demo-terbatas.md), [contoh proxy](../ops/reverse-proxy.example.md), [respons insiden](../ops/incident-response.md) dan [tata kelola data](../ops/data-governance.md).

[AGENTS.md](../AGENTS.md) memuat instruksi kerja agent di repositori.
