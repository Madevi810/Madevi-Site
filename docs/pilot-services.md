# Pilot Madevi Services

## 1. Identitas

F6 memakai **Identitas Visual dan Logo** sebagai contoh jasa untuk uji tertutup. Kontrak pilot `visual_identity.v1` mencakup satu brief, penawaran per pesanan, draf visual, dan berkas hasil WebP. Paket jasa dan harga publik menunggu pilihan Ade.

## 2. Tujuan

Pemesan menjelaskan kebutuhan, menyetujui lingkup dan harga, meninjau draf, dan mengunduh hasil dari akun yang membuat pesanan. Pemilik menjalankan pekerjaan dari panel yang menyimpan status dan riwayat.

## 3. Fitur

1. Pemesan masuk melalui **Profil**, membuka **Madevi Services**, dan mengirim brief.
2. Pemilik membuka **Pesanan jasa** di panel admin, memilih pesanan, memulai analisis, lalu menyimpan lingkup dan harga dalam rupiah.
3. Pemesan membuka rincian pesanan dan memilih **Setujui lingkup dan harga**. Pemilik kemudian memulai pengerjaan.
4. Pemilik mengunggah draf. Pemesan membuka gambar privat dan memilih **Minta revisi** atau **Setujui draf**. Permintaan revisi mengembalikan pekerjaan ke tahap pengerjaan draf.
5. Pemilik mengunggah hasil setelah persetujuan draf. Pemesan menggunakan **Unduh hasil WebP**. Akses hasil berlaku 30 hari pada pilot dan dapat dicabut dengan alasan melalui panel.

## 4. Data dan izin

Migrasi `011_service_orders` menambahkan tabel pesanan, berkas privat, dan peristiwa. Pesanan memakai versi optimistis. Perubahan penawaran membuat persetujuan dari versi sebelumnya kedaluwarsa. Transaksi mengikat status, unggahan, peristiwa, dan audit. Brief serta berkas dibatasi pada pemesan dan pemilik yang memenuhi pemeriksaan sesi. Akses berkas memerlukan versi saat ini. Unduhan berhasil dicatat tanpa menaruh isi brief maupun berkas di log.

Berkas tersimpan terpisah dari pustaka media publik dan tidak memiliki URL statis. Gambar JPEG, PNG, atau WebP statis dibatasi 2 MB dan diubah ke WebP. Pengecekan isi gambar, ukuran piksel, kepemilikan pesanan, dan status terjadi di server. Masa akses hasil merupakan batas unduhan. Penghapusan data produksi, retensi cadangan, dan ketentuan penyerahan aset sumber masih menunggu Ade. Database sintetis dibersihkan setelah pengujian selesai.

## 5. Ketergantungan

Pilot memakai PostgreSQL, Better Auth, dan pengolahan gambar Sharp yang sudah dipakai Madevi. Jalankan migrasi dan terapkan kembali [hak role](../database/roles.example.sql). `MADEVI_SERVICES_PILOT=true` hanya berlaku untuk development dengan origin dan PostgreSQL loopback, tanpa proxy tepercaya, pada database bernama `madevi_ci_*`. Flag ini tidak membuka pemesanan di staging atau produksi.

## 6. Contoh

Gunakan nama fiktif **Klub Baca Lentera** dan brief yang menjelaskan bahwa logo dipakai di materi digital. Buat penawaran sintetis untuk satu draf, satu putaran tinjau, dan satu hasil WebP. Pemilik memakai gambar sederhana sebagai draf dan hasil uji. Contoh dalam harness hanya dijalankan di database terisolasi. [Skenario uji](../scripts/qa-services.mjs)

## 7. Kriteria selesai

Brief hanya terlihat oleh pemesan dan pemilik. Pengerjaan menunggu persetujuan atas versi lingkup dan harga yang berlaku. Serah terima menunggu persetujuan draf. Pesanan hanya terlihat di akun yang berhak. Berkas gagal diunduh oleh akun lain, setelah versi berubah, saat masa akses berakhir, atau setelah dicabut. Verifikasi mencakup pengulangan kirim brief, konflik persetujuan, revisi draf, audit, dan penggunaan panel dalam browser.

### Bukti pengujian lokal 3 Desember 2026

`npm run typecheck`, `npm test` dan `npm run test:integration` keluar dengan status 0. Suite memakai PostgreSQL 18 terisolasi, build staging dan Chromium. API membuktikan bahwa pengiriman ulang brief menghasilkan satu pesanan, persetujuan bersamaan menghasilkan satu perubahan, dan berkas gagal diakses oleh akun lain, lewat versi usang, setelah kedaluwarsa, serta setelah dicabut. Chromium menjalankan alur pemesan di ponsel dan pemilik di desktop hingga unduhan WebP. Axe melaporkan nol pelanggaran pada area utama pemesan yang diperiksa. Pemeriksaan dengan pembaca layar secara manual masih terbuka.

`check:ready` mengonfirmasi skema dan hak role web. Smoke tambahan mengonfirmasi halaman dan API pemesanan tertutup pada build staging ketika flag uji diaktifkan. Regresi F0–F5, backup terenkripsi dan restore juga lulus di suite lokal. [Cuplikan panel pemilik](screenshots/services-panel.png), [cuplikan serah terima](screenshots/services-serah-terima.png)

## Syarat aktivasi

Ade menetapkan jasa yang siap dikerjakan, lingkup, harga atau metode penawaran, contoh hasil yang disepakati, serta kebijakan retensi. Pembayaran dan penerbitan paket menunggu keputusan terpisah. Katalog F7 Madevi Shop sudah tersedia dan entri pertama menunggu materi Ade. [Urutan pengembangan](lanjutan.md)
