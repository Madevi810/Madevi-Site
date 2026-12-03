# Katalog Madevi Shop

## 1. Identitas

F7 menyediakan katalog publik di `/ruang/shop`. Halaman menampilkan status kosong sampai pemilik menerbitkan produk. Tidak ada produk contoh yang dimasukkan ke katalog. Pada fase ini afiliasi melekat pada entri produk. Kategori yang tersedia adalah **Produk Edukasi** dan **Peralatan Belajar**.

## 2. Tujuan

Pengunjung mencari produk, melihat foto, deskripsi, toko dan waktu pemeriksaan, lalu membuka toko mitra dari halaman produk. Keterangan komisi ditampilkan sebelum tautan toko. Harga dan ketersediaan produk perlu dikonfirmasi di toko.

## 3. Fitur

1. Masuk ke `/admin?panel=content&room=shop` dan pilih **Produk afiliasi**.
2. Isi nama, slug, kategori, deskripsi, toko mitra, dan tautan HTTPS. Isi tanggal pemeriksaan dan, bila ada, harga indikatif dalam rupiah serta informasi stok.
3. Pilih **Unggah foto produk** atau masukkan ID foto publik dari pustaka Madevi. Isi teks alternatif dan sumber atau atribusinya. Centang konfirmasi hak publikasi foto serta deskripsi.
4. Pilih **Simpan draf**. Foto baru diunggah ke pustaka saat draf disimpan. Buka **Revisi dan pratinjau**, periksa tampilan serta tujuan tautan, lalu pilih **Ajukan**, **Setujui**, dan **Terbitkan**.
5. Saat tautan rusak, buat revisi dengan status **Sementara tidak tersedia**, lalu terbitkan revisi itu untuk menyembunyikan tombol toko. Pilih **Arsipkan** untuk menarik produk dari katalog, pencarian, dan akses foto publik yang hanya terkait produk tersebut.

Jika unggahan selesai tetapi draf gagal, editor mempertahankan ID foto dan menampilkan statusnya. Ulangi simpan dengan editor terbuka untuk memakai ID yang sama, termasuk jika hasil unggahan sebelumnya belum pasti. Jika ada konflik, lihat revisi terbaru, tinjau perbedaan, dan pilih revisi dasar sebelum menggabungkan isian. Gunakan pustaka untuk memakai kembali foto atau menghapus foto yang bebas dari referensi. [Pemulihan dari panel](admin.md#katalog-madevi-shop)

## 4. Data

Jenis `shop_product` memakai format `shop.v1` pada badan revisi dan satu foto pada `metadata.mediaIds`. Harga indikatif berlaku selama tujuh hari kalender dari tanggal pemeriksaan dalam zona Asia/Jakarta. Harga kosong atau kedaluwarsa menampilkan arahan untuk mengecek toko mitra. Tautan eksternal memakai HTTPS dan `rel="sponsored noopener noreferrer"`. Aplikasi membuat tautan biasa dan tidak meminta data produk ke toko mitra dari server.

## 5. Ketergantungan

Katalog memakai konten, pencarian PostgreSQL, revisi, panel MFA, dan pustaka media yang sudah tersedia. Foto JPEG, PNG, atau WebP berukuran maksimal 2 MB diunggah dan diproses menjadi WebP. Foto hanya dapat dibaca publik saat terkait revisi terbit. F7 tidak menambah migrasi atau kredensial layanan.

## 6. Contoh

Harness browser memakai satu produk dan gambar sintetis di basis data uji. URL memakai domain `example.invalid` dan tidak dibuka. Untuk entri nyata, gunakan nama, foto berizin, deskripsi, dan URL afiliasi dari Ade. [Skenario uji](../scripts/qa-shop.mjs)

## 7. Kriteria selesai

Katalog menampilkan keadaan kosong tanpa data palsu. Draf yang belum lengkap tersimpan, sementara publikasi memerlukan foto berizin, deskripsi, kategori, toko, tautan HTTPS, dan tanggal pemeriksaan. Produk yang terbit tampil berdasarkan riwayat versi, dapat difilter dan dicari, serta hilang saat diarsipkan. Tautan rusak dan harga kedaluwarsa punya tampilan yang jelas.

### Bukti lokal 3 Desember 2026

`npm run screenshots -- --shop-only` lulus pada PostgreSQL 18 lokal dengan Chromium. Cakupan meliputi katalog kosong, draf, unggah foto, izin foto sebelum dan sesudah terbit, filter kategori dan pencarian, tautan dengan atribut sponsor, revisi yang masih privat, harga kedaluwarsa, status tautan dan pengarsipan. Axe melaporkan nol pelanggaran pada area utama yang diperiksa. [Cuplikan katalog kosong](screenshots/shop-katalog-kosong.png), [cuplikan editor produk](screenshots/shop-editor.png), [cara mengambil ulang](screenshot.md)

`npm run typecheck`, 41 pengujian unit, dan `npm run test:integration` dengan build serta Chromium keluar dengan status 0. Suite memakai PostgreSQL 18 kosong dan mengulang pengujian F0–F6 bersama F7. Pemeriksaan ini memakai working tree lokal pada branch `work`.
