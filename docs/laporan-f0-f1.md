# Verifikasi lokal Madevi F0 dan F1

Pemeriksaan dimulai pada branch `work` dengan working tree bersih dan HEAD `09c4a1ab73f1b925bd2cc46ad6239fe559189814`, sesuai `main` V0.0.0.23 di GitHub. Run `46079683860` pada SHA itu lulus build dan smoke image, lalu gagal pada Trivy. Log mencatat APT gagal mempercayai sertifikat Debian dan build tetap memakai paket PAM lama. [Commit baseline](https://github.com/Madevi810/Madevi-Site/commit/09c4a1ab73f1b925bd2cc46ad6239fe559189814), [run CI baseline](https://github.com/Madevi810/Madevi-Site/actions/runs/46079683860)

## F0

| Kriteria | Perubahan dan hasil lokal |
| --- | --- |
| Image produksi | APT memakai CA tepercaya melalui mount BuildKit dan wajib memperoleh semua indeks sebelum memperbarui paket. Pemeriksaan awal dengan CA tepercaya menemukan dua pembaruan tambahan untuk `libzstd1` dan `zlib1g`. Build akhir menaikkan kedua paket serta PAM. Image `sha256:ec4c32c339980f63d6fbd55cfca1645c96a1300f813ebdcc990e5ec2cc67d1d6` dipakai untuk smoke dan Trivy 0.69.3. Keduanya keluar dengan status 0. Trivy memakai basis GHCR dan memeriksa temuan HIGH/CRITICAL yang memiliki perbaikan. Smoke memeriksa non-root, filesystem baca-saja, cache terbatas, ketiadaan seed demo, migrasi, liveness dan readiness. |
| TOTP dan sesi | Migrasi `008_totp_consumption` menyimpan sidik jari berkunci dengan konsumsi atomik per faktor. Uji PostgreSQL membuktikan satu konsumsi dari dua permintaan bersamaan dan penolakan duplikat. Suite menguji enrollment serta login admin dengan kode baru di Chromium. Pengujian sesi juga mencakup MFA per sesi, pencabutan, kedaluwarsa dan kode pemulihan. |
| Penyimpanan konten | Kegagalan penyimpanan disimulasikan pada audit dalam transaksi create, revise dan publish. API mengembalikan 503 dengan ID yang sama pada respons dan header. Slug dapat dipakai setelah create gagal, revisi lama tetap aktif setelah edit gagal, dan artikel beserta lampirannya tetap privat setelah terbit gagal. URL rujukan yang salah mendapat 400. Konflik revisi atau slug mendapat 409. |
| Akses dan operasi | PostgreSQL dan Chromium memeriksa kepemilikan media privat, perubahan identitas, pembatasan akun, pemisahan kuota login lintas akun serta browser dan pengabaian forwarded IP langsung. Uji role memeriksa pemisahan web, migrasi, backup, operasi dan pemeliharaan. Restore AES-GCM dan rollback Compose lulus di lingkungan sintetis. |

Saat aktivasi, jalankan migrasi sebagai pemilik skema dan terapkan kembali hak dari `database/roles.example.sql`. CI `47076563706` pada branch `work` SHA `2dcced5915eb3c5851941d7e08ec157e7d322e9f` lulus typecheck, tes unit, PostgreSQL dan Chromium, pemulihan terenkripsi, rollback Docker, smoke dan Trivy. Smoke dan Trivy memakai image yang sama, `sha256:eea510d1ab3347116d6856e2e544a159654d4473e7ee196ae8a926963dc9c86d`. Pemindaian mencakup HIGH dan CRITICAL yang punya perbaikan. Run tersebut menjadi baseline pekerjaan audit lanjutan. [Run CI pada SHA pilot](https://github.com/Madevi810/Madevi-Site/actions/runs/47076563706), [workflow CI](../.github/workflows/ci.yml), [aktivasi default](aktivasi-default.md)

Setelah F1, image gabungan `sha256:2fe6247c853830ed4dab6d45c11d031ca193d6b36c8694bb35c1b7fed0f78c0d` kembali lulus smoke test dan Trivy dengan status 0. Pemindaian memakai batas HIGH/CRITICAL yang memiliki perbaikan.

## F1

Pilot memakai 830 kata, kategori `biologis`, dan tiga rujukan yang diperiksa. Format Explore terstruktur tersimpan pada JSON revisi yang sudah ada. Uji Chromium pada PostgreSQL 18 keluar dengan status 0. Pemilik menyimpan draf pendek, menerima 422 saat mengajukannya, lalu melengkapi, memeriksa pratinjau dan menerbitkan revisi. Daftar, filter, `/cari` dan halaman baca menampilkan publikasi. Uji membuktikan versi publik dan lampirannya bertahan saat revisi baru disimpan, lalu hilang dari akses publik setelah diarsipkan. [Naskah, sumber dan prosedur pilot](explore-fotosintesis.md), [uji browser](../scripts/qa-explore.mjs)

Pemeriksaan mencakup fokus keyboard dari tab **Materi** ke panel baca, pohon aksesibilitas Chromium dan axe dengan tema terang serta gelap pada lebar 320 dan 1.440 piksel. Axe melaporkan nol pelanggaran pada area utama yang diperiksa. Uji dengan perangkat pembaca layar secara manual masih terbuka.

Tiga gambar dari `npm run screenshots -- --explore-only` memperlihatkan aplikasi yang dijalankan dengan PostgreSQL uji dan akun pemilik sintetis. [Desktop](screenshots/explore-desktop.png), [ponsel](screenshots/explore-ponsel.png), [editor pemilik](screenshots/explore-editor.png)

## Perintah verifikasi

| Perintah | Hasil |
| --- | --- |
| `npm run typecheck` dan `npm test` | Status 0. Enam belas berkas uji lulus, termasuk batas 699/700 kata, format dan rujukan Explore. |
| `npm run test:integration` dengan PostgreSQL 18, `MADEVI_TEST_BUILD=1`, `MADEVI_VISUAL_CHECK=1`, dan `MADEVI_TEST_LOAD=1` | Log suite mencapai penanda lulus akhir. Alur Explore, SMTP loopback, migrasi, MFA, kegagalan penyimpanan, backup dan restore lulus. Uji beban lokal mencatat nol error pada 30 permintaan dan p95 297 ms. |
| `npm run build` dan `bash scripts/test-runtime-container.sh` | Status 0 pada build Docker dan pemeriksaan runtime lokal. |
| `bash scripts/test-db-roles.sh`, `bash scripts/test-encrypted-backup.sh`, `node scripts/test-docker-rollback.mjs` | Status 0 dengan PostgreSQL dan proyek Compose sintetis. |
| `npm run check:ready` dan `npm run ops:ready` | Status 0 pada konfigurasi sintetis yang sesuai. `ops:ready` menampilkan pengaturan operator dan layanan opsional yang menunggu diisi. |
| Semgrep dengan `.semgrep.yml`, `scripts/check-repo-secrets.mjs`, `npm audit --omit=dev --audit-level=high` | Status 0. Tiga aturan Semgrep menghasilkan nol temuan dan audit dependensi runtime melaporkan nol advisory. |

## Kondisi integrasi

| Status | Cakupan |
| --- | --- |
| Fitur teruji di lokal | Build dan runtime Next.js, PostgreSQL 18 terisolasi, SMTP loopback, MFA, editor dan akses konten, backup dan restore, status pekerja serta rollback Docker Compose. |
| Integrasi siap dikonfigurasi | `check:ready` memeriksa skema, role web dan SMTP jika diisi. `ops:ready` memeriksa konfigurasi serta skema dan menampilkan konfigurasi opsional serta pekerja yang menunggu laporan. Gunakan konfigurasi default untuk Compose, reverse proxy, PostgreSQL, SMTP dan Google opsional. |
| Layanan teruji pada tujuan | Bukti staging dan produksi menunggu pilihan Ade, kredensial serta akses host. Pengujian tujuan mencakup domain/TLS, koneksi PostgreSQL, pengiriman dan penerimaan SMTP, callback Google bila diaktifkan, timer worker, retensi, pemulihan di luar host, batas proxy dan alarm operator. |

Demo development tetap tersedia melalui `scripts/seed-demo.mjs` dengan pengaman loopback dan konfigurasi development. Image produksi mengecualikan seed itu dan Playwright, memakai mode production, serta mencantumkan `MADEVI_DEMO_MODE=false` saat build. Screenshot diambil dari aplikasi lokal pada PostgreSQL uji. [Skrip screenshot](screenshot.md), [demo development](../ops/demo-terbatas.md)
