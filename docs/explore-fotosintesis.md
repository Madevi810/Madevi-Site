# BM pilot Apa Itu Fotosintesis?

## 1. Identitas

Artikel berbahasa Indonesia untuk Explore & Learn dalam kategori **Biologis**, dengan slug `apa-itu-fotosintesis`. Pemilik editorial adalah Ade. Dokumen ini mengikuti usulan pilot dalam catatan Muse. Nomor BM dan status pada registri sumber menunggu pencocokan arsip.

## 2. Tujuan

Setelah membaca, pembaca dapat menerangkan cara tumbuhan menggunakan cahaya, membedakan sumber energi dari sumber karbon, dan menghubungkan fotosintesis dengan pertumbuhan serta rantai makanan. Contoh tanaman kacang menjelaskan perbedaan antara mengamati pertumbuhan dan mengukur fotosintesis.

## 3. Fitur

Pembaca membuka materi dari daftar Explore, filter kategori atau `/cari`. Halaman baca menampilkan ringkasan, estimasi waktu baca, penjelasan konsep, fungsi, contoh dan rujukan. Status video ditampilkan di samping tab **Materi**. Rancangan BV Full akan menjelaskan aliran bahan dan energi. Rancangan BV Clip akan merangkum perbedaan antara peran cahaya dan peran karbon dioksida.

## 4. Data

Isi memakai tipe `explore_article` dan format `explore.v1` dengan bagian `concept`, `purpose`, dan `examples`. Metadata menyimpan kode kategori `biologis`, ringkasan, tag dan rujukan. Naskah orisinal Madevi memiliki 830 kata isi dengan estimasi baca lima menit. PostgreSQL menyimpan draf dan revisi terbit saat pemilik menggunakan panel. [Berkas artikel](../database/seeds/explore-fotosintesis.json)

Rujukan diperiksa pada 2 Desember 2026. OpenStax mendukung mekanisme dan peran fotosintesis. Smithsonian mendukung penjelasan dasar tumbuhan. NASA mendukung contoh fitoplankton dan aliran karbon. Naskah memakai penjelasan orisinal dan tautan rujukan. [OpenStax Biology 2e](https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis), [Smithsonian Science Education Center](https://ssec.si.edu/node/915), [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/what-are-phytoplankton/)

## 5. Ketergantungan

Gunakan akun pemilik dengan MFA, PostgreSQL dan alur editorial Madevi. Pencarian memakai judul revisi terbit pada PostgreSQL. Gambar atau video yang ditambahkan nanti memerlukan sumber, izin dan atribusi. Siapkan teks alternatif untuk gambar serta takarir atau transkrip untuk video.

Tujuh belas label akar Explore mengikuti lampiran Ade. Kode pilot berasal dari label untuk menjaga filter tetap stabil. Saat arsip Muse tersedia, cocokkan nama dan kode asli, BM dan BV, riwayat registri serta naskah. Periksa khusus identitas BM Explore 115–129, status internal School dan Line, serta spesifikasi ujian yang berbeda. Angka 160 menghitung rancangan yang dilaporkan Muse. Impor massal menunggu rekonsiliasi dan instruksi Ade.

## 6. Contoh penggunaan

1. Masuk ke `/admin`, pilih **Ruang Madevi → Explore & Learn**, lalu pilih format **Artikel Explore**.
2. Isi naskah, ringkasan dan rujukan dari berkas artikel. Gunakan baris kosong untuk memisahkan paragraf. Tambahkan lampiran hanya setelah memeriksa hak penggunaan, lalu simpan draf.
3. Buka **Revisi dan pratinjau**, periksa per bagian, lalu pilih **Ajukan → Setujui → Terbitkan**.
4. Buka `/ruang/explore?category=biologis`, cari `fotosintesis` pada `/cari`, lalu buka `/baca/explore/apa-itu-fotosintesis`.

## 7. Kriteria selesai

- Draf pendek dapat disimpan. Pengajuan dan penerbitan memerlukan tiga bagian berisi, minimal 700 kata isi, ringkasan, kategori dan minimal tiga rujukan HTTPS yang berbeda.
- Pemilik dapat meninjau dan merevisi naskah. Pengunjung hanya melihat revisi terbit melalui daftar, filter, pencarian dan halaman baca. Pengarsipan juga mencabut akses publik ke lampiran yang hanya terikat pada revisi itu.
- Halaman diperiksa di ponsel dan desktop dengan keyboard, peran aksesibilitas, pembatasan animasi dan pemeriksaan otomatis. Ade menentukan status BM dan publikasi pada lingkungan tujuan.
