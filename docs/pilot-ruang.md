# Pilot Tutorial, Tools, School, dan Line

Pilot ini berasal dari mandat tujuh ruang yang disusun untuk Ade pada 2 Desember 2026. Naskah Tutorial dan School dapat dimasukkan sebagai draf melalui panel pemilik. Harness memasukkan dan menerbitkan fixture hanya pada database uji lokal. Status BM dari arsip Muse menunggu konfirmasi Ade.

## F2 · Tutorial & Problem Solve

1. **Identitas.** Cadangkan Folder Latihan ke Drive Eksternal, dalam kategori Keterampilan Digital dengan kode `keterampilan-digital`.
2. **Tujuan.** Pembaca menyalin dua berkas latihan ke penyimpanan terpisah dan memeriksa salinan melalui pemulihan ke folder kosong.
3. **Fitur.** Editor Gejala, Alat, Langkah Rinci, Solusi, dan Verifikasi memakai riwayat bersama di panel. Pembaca melihat peringatan K3 sebelum instruksi yang bersangkutan. Daftar dapat difilter menurut kategori dan kesulitan.
4. **Data.** Format `tutorial.v1`. ID alat dan langkah adalah UUID yang tetap ketika instruksi diubah atau urutannya digeser. Waktu tiap langkah disimpan dalam menit. Ceklis disimpan di browser per slug dan revisi terbit. Daftar dan API memakai kategori stabil serta `easy`, `medium`, atau `advanced`.
5. **Ketergantungan.** PostgreSQL dan alur konten bersama. Ceklis tetap bekerja selama halaman terbuka jika penyimpanan browser tidak tersedia. Kategori Kesehatan & P3K dan topik yang ditandai berisiko mewajibkan kondisi berhenti, peringatan, pemeriksaan sumber, serta persetujuan pemilik pada revisi yang akan diterbitkan. [Panduan panel](admin.md#terbitkan-dan-pulihkan-konten)
6. **Contoh.** Buka **Ruang Madevi → Tutorial & Problem Solve → Tutorial terstruktur**. Teks asli, berkas latihan dan tiga rujukan tersedia dalam [fixture panduan cadangan](../database/seeds/tutorial-cadangan.json).
7. **Kriteria selesai.** Draf parsial tersimpan, pengajuan tidak lengkap ditolak, urutan publik mengikuti revisi terbit, ceklis dapat dipakai dengan keyboard, filter bekerja, dan arsip ditarik dari baca publik.

## F3 · Tools & Equipment

1. **Identitas.** Konverter satuan panjang versi 1, dalam kelompok Kalkulator & Konverter.
2. **Tujuan.** Pengunjung mengubah satuan dan memeriksa faktor konversi serta hasil pembulatan.
3. **Fitur.** Pilihan milimeter, sentimeter, meter, kilometer, inci, dan kaki. Desimal memakai koma atau titik. Hasil dan rumus diperbarui pada masukan yang sah.
4. **Data.** Registry menyimpan ID, versi, skema, faktor mikrometer dan perhitungan bilangan bulat. Masukan memiliki 1–12 digit sebelum koma dan maksimal enam digit desimal. Hasil memakai paling banyak enam digit desimal dengan pembulatan ke atas pada nilai tengah.
5. **Ketergantungan.** Perhitungan berjalan di browser. Halaman alat memakai navigasi Madevi. [Faktor konversi NIST](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors)
6. **Contoh.** Buka `/ruang/tools/konverter-panjang`. Satu inci sama dengan 2,54 cm, sedangkan 2,5 kaki sama dengan 762 mm.
7. **Kriteria selesai.** Faktor acuan, input lokal, hasil sangat besar, pembulatan di batas, input salah, dan alur layar lulus uji.

## F4 · Madevi School

1. **Identitas.** Bab Pecahan Biasa, SD kelas 4, semester 1, Matematika, edisi belajar mandiri 1.
2. **Tujuan.** Pelajar mengenali pembilang dan penyebut, melihat pecahan senilai, lalu memeriksa pemahaman.
3. **Fitur.** Empat bagian materi, lima soal formatif dengan pembahasan, dan skor latihan terbaik per revisi. Pelajar yang masuk dapat mengulang. Empat jawaban benar mencapai target latihan.
4. **Data.** Format `school.v1` menyimpan jenjang, kelas, semester, mata pelajaran, versi materi, isi, dan soal. PostgreSQL menyimpan skor terbaik dan jumlah percobaan per akun dan revisi. Penilaian mengunci publikasi yang sedang dipakai. Pemilik dapat meninjau kunci. Peserta mendapat kunci dan pembahasan setelah pengiriman jawaban yang sah. Seed Pecahan Biasa dengan kunci telah tersedia melalui riwayat Git.
5. **Ketergantungan.** Sesi Madevi, PostgreSQL, migrasi `009_school_progress`, dan hak runtime. Pengelompokan kelas dan semester adalah pilihan editor untuk pilot belajar mandiri. Pemakaian kurikulum resmi atau data anak sungguhan memerlukan keputusan Ade.
6. **Contoh.** Buka **Ruang Madevi → Madevi School → Bab dengan latihan formatif**. Materi, soal dan rujukan ada di [naskah Pecahan Biasa](../database/seeds/school-pecahan.json). Isi berada di atas ambang 500 kata.
7. **Kriteria selesai.** Pemilik mengedit dan menerbitkan bab, pengunjung anonim membaca, peserta masuk menjawab, skor dan pembahasan berasal dari server, akun lain memiliki progres sendiri, dan revisi soal baru membuka progres baru.

Asesmen formal membutuhkan keputusan Ade tentang jenjang, jenis penilaian, sumber soal, dan kebijakan peserta. Setelah itu siapkan bank soal dan kunci baru melalui pengelolaan privat, versi butir, jumlah percobaan, waktu pembukaan pembahasan, rekap hasil serta kebutuhan data minimum. Data anak, sertifikat, dan klaim kurikulum resmi memerlukan persetujuan dan verifikasi tersendiri.

## F5 · Madevi Line

1. **Identitas.** Uji profil dan hubungan tertutup dengan akun sintetis.
2. **Tujuan.** Penguji mengatur visibilitas, menjalin atau mencabut pertemanan, memblokir, dan mengirim laporan ke pemilik.
3. **Fitur.** Visibilitas profil hanya saya, teman, atau anggota uji. Pencarian memakai nama pengguna persis di ruang uji. Blokir menutup akses dua arah serta menghapus permintaan dan pertemanan. Buka blokir memungkinkan permintaan baru. Laporan masuk ke antrean **Laporan & Dukungan**.
4. **Data.** Migrasi `010_line_pilot` memberikan satu profil per keanggotaan dan satu relasi per pasangan. Transaksi memakai urutan kunci peserta yang konsisten. Profil menampilkan nama dan bio yang diisi di Line. Kontak dan tanggal lahir akun tetap di luar respons Line.
5. **Ketergantungan.** `MADEVI_LINE_PILOT=true` berlaku dalam mode dev dengan origin dan PostgreSQL loopback, tanpa proxy tepercaya, pada database `madevi_ci_*`. Operator harness memasukkan akun uji ke tabel keanggotaan. Staging dan produksi tetap tertutup. Izin masuk, moderasi dan privasi pengguna nyata memerlukan persetujuan terpisah.
6. **Contoh.** Suite mengisi dua akun sintetis dan memakai `/ruang/line`. Jendela anonim menampilkan status tertutup dan akun di luar daftar uji mendapat respons 404 dari API.
7. **Kriteria selesai.** Pengujian mencakup visibilitas, permintaan timbal balik, cabut relasi, perlombaan terima/blokir, akses dua arah setelah blokir, pembukaan blokir, laporan dan antrean admin. Jalur publik untuk daftar, cari, baca dan media menutup konten Line. Feed, pesan, mention, grup dan lampiran Line masuk ke tahap setelah desain dan izin disetujui.

## Verifikasi lokal

Gunakan satu database PostgreSQL baru dalam satu container berlabel `madevi.scope=synthetic-ci` di port loopback 25435. Cara menyediakan container uji mengikuti [workflow CI](../.github/workflows/ci.yml). Berikan `MADEVI_TEST_DATABASE_URL` dan ID container heksadesimal melalui `MADEVI_TEST_DOCKER_CONTAINER`. Jalankan `npm run test:integration` dengan `MADEVI_VISUAL_CHECK=1` untuk menjalankan Chromium. Jika perlu, isi `MADEVI_CHROMIUM_PATH` dengan lokasi executable Chromium. `MADEVI_TEST_BUILD=1` memeriksa build dan smoke staging. `MADEVI_TEST_ROOM_SHOTS=1` menyimpan gambar lokal dari adegan browser pilot. Gunakan target uji baru untuk pengulangan sepenuhnya. [Uji browser dan API](../scripts/qa-room-pilots.mjs), [laporan F0 dan F1](laporan-f0-f1.md)

### Bukti rilis lokal, 2 Desember 2026

Branch kerja `work` berangkat dari commit `09c4a1ab73f1b925bd2cc46ad6239fe559189814`. Hasil baru berasal dari working tree lokal. `npm run typecheck`, `npm test` (17 berkas uji), pemeriksaan pola secret, dan uji role database keluar dengan status 0. `check:ready` menerima role web setelah migrasi dan menolak role migrasi. `ops:ready` mengonfirmasi koneksi, skema dan laporan worker dispatch pada konfigurasi uji. Jadwal, backup dan alarm untuk host tujuan menunggu pengaturan Ade.

Image `sha256:c179eb6c6e3b6d6198d1373db4e2dbc6efd822b99606cb0187f43c8380b855de` lulus smoke runtime dan Trivy 0.69.3 dengan status 0. Pemindaian memakai basis kerentanan GHCR dengan cakupan HIGH/CRITICAL yang memiliki perbaikan. Smoke menguji skema, role web, filesystem baca-saja, proses non-root, tidak adanya fixture sintetis, dan gerbang Line tertutup meski flag uji diisi pada staging. [Workflow yang dipakai](../.github/workflows/ci.yml), [skrip smoke](../scripts/test-runtime-container.sh)

Uji PostgreSQL 18 dan Chromium memeriksa Tutorial, konverter, School, dan Line melalui alur publik dan panel pemilik. Uji mencakup ceklis dengan keyboard, pohon aksesibilitas Tutorial, latihan dengan progres terpisah, relasi dan blokir serentak, serta hilangnya tampilan privat Line setelah logout. Axe tidak menemukan pelanggaran pada area utama yang diperiksa di lebar 320 dan 1.440 piksel dalam tema terang dan gelap. Pemeriksaan manual dengan perangkat pembaca layar masih terbuka. [Cuplikan Tutorial](screenshots/tutorial-ceklis.png), [konverter](screenshots/konverter-panjang.png), [hasil latihan](screenshots/school-hasil-kuis.png), [Line publik](screenshots/line-tertutup.png), [Line pilot](screenshots/line-pilot.png)

Pengulangan penuh `npm run test:integration` dengan build, browser dan beban ringan keluar dengan status 0 dari database kosong. Selain pilot baru, suite menguji ulang artikel Explore, kegagalan transaksi, konkurensi TOTP, akses media, backup terenkripsi, restore, pembatasan akun, dan peran database. Uji beban lokal mencatat 30 permintaan dengan tiga permintaan bersamaan, nol error dan p95 83 ms. CI pilot lulus pada SHA `2dcced5915eb3c5851941d7e08ec157e7d322e9f`. Pemeriksaan host tujuan mengikuti penyiapan dan keputusan Ade. [CI pilot](https://github.com/Madevi810/Madevi-Site/actions/runs/47076563706)

## Fase yang menunggu keputusan Ade

| Fase | Masukan yang diperlukan |
| --- | --- |
| F6 · Madevi Services | Pilih satu jasa yang siap dijalankan dan tetapkan lingkup, harga atau cara pemberian penawaran, bentuk hasil, dan retensi berkas privat untuk aktivasi. [Pilot lokal Services](pilot-services.md) |
| F7 · Madevi Shop | Halaman katalog siap diisi melalui admin. Berikan satu tautan afiliasi serta foto dan deskripsi yang boleh dipakai untuk produk pertama. [Katalog Madevi Shop](pilot-shop.md) |
| Rekonsiliasi BM dan BV | Berikan arsip Fundamental V2 atau registri asli Muse. Angka 160 rancangan, identitas Explore 115–129, status School/Line, dan variasi spesifikasi ujian menunggu pencocokan. |
| Aktivasi | Domain, TLS, provider dan kredensial, verifikasi pembaca layar manual, kebijakan publik, retensi, alarm, serta pemulihan di host tujuan. |
