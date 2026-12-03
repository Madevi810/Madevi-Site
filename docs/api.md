# Rujukan API Madevi

API ini digunakan antarmuka Next.js pada origin Madevi. Origin adalah skema dan alamat website, misalnya `https://madevi.example`. Untuk metode yang mengubah data, sertakan header `Origin` sesuai `BETTER_AUTH_URL`. Gunakan sesi cookie dari login normal. Endpoint pengelola memeriksa izin di server. Peran istimewa memerlukan bukti MFA pada sesi tersebut. Operasi host juga memeriksa ulang kata sandi ketika membuat pekerjaan baru.

## Respons, log dan percobaan ulang

Endpoint JSON Madevi mengirim respons sesuai operasi, misalnya `{"ok":true}` atau `{"id":"…","status":"queued"}` dengan HTTP 202 saat pekerjaan tercatat. Lampiran dikirim sebagai byte dengan header yang membatasi cara browser membuka file. Header `X-Request-Id` dibuat server. Sertakan ID, waktu, dan tindakan saat melaporkan masalah.

```json
{
  "error": {"code": "CONFLICT", "message": "Data telah berubah atau tindakan bertentangan dengan status saat ini."},
  "requestId": "b7295b06-b7ff-4db2-a256-d5ab58a59298"
}
```

Kode aplikasi meliputi `INVALID_INPUT` (400/422), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `BODY_TOO_LARGE` (413 jika endpoint menyatakannya), `UNSUPPORTED_MEDIA` (415), `RATE_LIMITED` (429), dan `UNAVAILABLE` (503). Ikuti `Retry-After` dalam detik pada 429. Jeda dapat berupa batas atas putaran. Pesan manusia dapat berubah. Better Auth mempertahankan kontrak library dan probe mempertahankan kontrak status probe. Next.js juga menangani metode yang tidak didukung sebelum handler.

Bila koneksi putus atau server menjawab 503 saat menulis, periksa dahulu status server. Percobaan untuk aksi berulang harus memakai ID dan isi asli. ID pesan admin bernama `requestId`, ID laporan bernama `requestId`, ID pekerjaan ops bernama `id`, dan aksi percakapan memakai `id` saat membuat atau `postId` saat membalas. ID keamanan korelasi di header berbeda dari ID tindakan dalam body. Saat 409, muat ulang objek serta versinya sebelum mengajukan tindakan baru. Tindakan tanpa ID pengulangan mengandalkan versi, identitas objek atau batas alur masing-masing sehingga periksa perubahannya sebelum mengirim ulang.

JSON standar dibaca hingga 32.000 byte. Batas 64.000 byte UTF-8 khusus untuk POST pembuatan draf dan PATCH revisi konten. Unggahan memakai batas masing-masing. Kegagalan server dicatat dengan route statis, metode, waktu dan ID. Worker menulis hasil serta ID pekerjaan ke journal host. Log dan ID harus digunakan bersama audit untuk penelusuran. [Pencatatan operasi](operasional.md)

Ukuran draf dan revisi dibatasi 32.000 karakter JSON untuk `body` dan 20.000 karakter JSON untuk `metadata`. Hitungan karakter memakai unit UTF-16 dari hasil serialisasi JSON, termasuk kutip, escape, UUID dan tanda baca JSON. Ukuran permintaan memakai byte UTF-8 dari seluruh JSON. Server juga memeriksa bentuk yang akan disimpan, termasuk saat menyalin atau memulihkan revisi. Batas per bidang masing-masing format tetap berlaku. Pelampauan batas HTTP mendapat 413 `BODY_TOO_LARGE`, sedangkan isi, metadata atau JSON tidak valid mendapat 400. Gerbang pengajuan atau penerbitan yang belum terpenuhi mendapat 422. Slug yang dipakai atau revisi usang mendapat 409. Kegagalan penyimpanan mendapat 503 dengan ID korelasi di isi respons dan header. Konten, revisi, lampiran, status terbit dan audit mengikuti transaksi yang sama.

### Artikel Explore

Gunakan `space: "explore"`, `type: "explore_article"`, dan `body` dengan bentuk berikut. Jalur create, detail, revisi dan status memakai route admin yang sama.

```json
{
  "format": "explore.v1",
  "concept": ["Paragraf penjelasan konsep."],
  "purpose": ["Paragraf fungsi dan peran."],
  "examples": ["Paragraf contoh." ]
}
```

Setiap bagian memuat hingga 24 paragraf dengan maksimal 4.000 karakter per paragraf. Simpan draf singkat dengan bagian kosong bila diperlukan. Pengajuan dan penerbitan memberi 422 bila isi tiga bagian belum mencapai 700 kata atau ringkasan, kategori, dan minimal tiga URL rujukan HTTPS berbeda belum terpenuhi. `metadata.category` memakai kode stabil seperti `biologis`. Filter publik menerima kode tersebut melalui `category`. Jenis `article` tetap menggunakan format teks umum. [Contoh masukan lengkap](../database/seeds/explore-fotosintesis.json)

### Tutorial dan School

Tutorial memakai `space: "tutorial"`, `type: "structured_tutorial"`, dan `body.format: "tutorial.v1"`. Isi inti terdiri dari `symptoms`, `tools`, `steps`, `solutions`, dan `verification`. Alat memiliki `id` UUID dan `text`. Langkah menambahkan `minutes` dan `warning`. Pengajuan dan terbit memvalidasi kategori, kesulitan, bidang inti, urutan langkah yang tersimpan, waktu, dan minimal tiga sumber HTTPS berbeda. Daftar menerima `difficulty=easy|medium|advanced`. [Masukan Tutorial](../database/seeds/tutorial-cadangan.json)

Kategori `kesehatan-p3k` atau penandaan `body.safety.risk: "elevated"` mewajibkan format Tutorial terstruktur, `safety.stopWhen`, peringatan pada langkah berisiko, dan `safety.sourcesChecked: true`. Pemilik menyetujui dengan `{action:"approve",expectedRevision:3,safetyReviewed:true}`. Persetujuan dicatat pada revisi yang sama dan diperiksa ketika menerbitkan. Salinan dan pemulihan menjadi draf yang perlu ditinjau lagi. Tutorial teks umum berkategori `kesehatan-p3k` perlu dibuat dalam format terstruktur untuk pengajuan atau publikasi berikutnya. Publikasi lama tetap dibaca selama belum diarsipkan.

Bab School memakai `space: "school"`, `type: "school_chapter"`, dan `body.format: "school.v1"`. Pengajuan dan terbit memerlukan empat bagian modul dengan total minimal 500 kata, metadata pembelajaran, rujukan HTTPS, dan lima soal latihan dengan tiga pilihan serta pembahasan. Detail publik menyertakan `revision` dan soal dengan `prompt` serta `options`. Kunci dan pembahasan tersedia melalui admin dan hasil pengiriman latihan yang sah. Field `passed` pada API menyatakan target latihan tercapai. Contoh Pecahan Biasa di riwayat Git memuat kunci sejak pilot awal. [Masukan School](../database/seeds/school-pecahan.json)

## Akun, publikasi dan dukungan

| Metode dan route | Akses | Input dan hasil |
| --- | --- | --- |
| `GET /api/features`, `GET /api/health/live`, `GET /api/health/ready` | Publik | Flag email/Google, status proses, dan status koneksi/skema. Readiness memakai 503 jika dependensi gagal. |
| `GET/POST /api/auth/*`, `POST /api/register` | Bergantung aksi Better Auth. Registrasi butuh SMTP. | Registrasi Madevi menerima username, nama, tanggal lahir, kota, email, kata sandi, telepon opsional. Jalur Google dan pemulihan login mengikuti batas akun pengelola. |
| `GET/POST/PATCH /api/account/profile`, `GET/PATCH /api/account/social-profile` | Akun sendiri | GET data sendiri; POST profil melengkapi username dan tanggal lahir; PATCH menyimpan profil atau preferensi visibilitas sosial. |
| `GET/POST /api/account/sessions`, `POST /api/account/activity` | Akun sendiri | GET menampilkan hingga 50 sesi aktif dengan waktu dan ID internal. POST sessions mencabut sesi lain milik akun. POST activity memperbarui waktu terakhir dengan pembatas satu menit. |
| `GET/POST/DELETE /api/account/avatar` | Akun sendiri | GET varian `small`, `medium`, atau `large`; POST multipart `avatar` hingga 1 MB; DELETE hapus varian. |
| `GET /api/content`, `GET /api/content/:space/:slug` | Publik | Daftar mendukung `page`, `limit` (1–50), ruang, tipe, urut, pencarian, kategori dan tag. Detail hanya publikasi yang sah. |
| `GET/POST /api/school/:slug/quiz` | Akun sendiri | GET mengembalikan `revision`, `bestScore`, dan `attempts`. POST menerima `revision` dan lima indeks pilihan `answers` (0–2), lalu menilai dan mengembalikan pembahasan. Revisi usang mendapat 409. |
| `GET/PATCH/POST /api/line` | Akun pilot pada loopback | GET profil sendiri dan hubungan, atau profil melalui parameter `handle`. PATCH menerima `name`, `bio`, `visibility`. POST menerima `handle` dan aksi `request`, `accept`, `remove`, `block`, `unblock` atau `report`. Laporan juga menerima `message` dan UUID `requestId`. Gerbang tertutup atau akses profil yang tidak diizinkan menghasilkan 404. |
| `GET /api/media/:id` | Berdasar visibilitas dan relasi media | UUID. Pustaka privat diizinkan untuk pengelola berwenang atau penerima sah. PDF, TXT dan CSV diunduh sebagai lampiran. |
| `GET/POST /api/notifications` | GET umum tersedia untuk publik; POST butuh sesi | GET memakai kategori, limit dan cursor `after`. POST UUID menandai telah dibaca secara idempoten sesuai hak pengguna. |
| `POST /api/report` | Publik, origin wajib | JSON atau multipart. Isi 10–1.000 karakter, tautan HTTP(S) opsional, foto maksimal 2 MB, dan UUID `requestId` opsional. Maksimal tiga laporan per 24 jam. Pengulangan identik memakai identitas akun/peramban yang sama. |
| `GET/POST /api/support` | Akun sendiri | GET daftar `page` atau detail `id` dan cursor `before`, 25 pesan per halaman. Gunakan cursor respons untuk pesan lebih lama; tampilan satu halaman berurutan lama ke baru. POST `create` dengan UUID, judul hingga 160 dan isi hingga 4.000 karakter; `reply` membutuhkan `postId` dan `version`. |

## Panel admin

| Metode dan route | Hasil dan batas penting |
| --- | --- |
| `GET /api/admin/summary`, `GET /api/admin/monitoring` | Agregat ringkasan serta sumber, waktu dan kesegaran pengukuran. Monitoring mencakup handler terpilih, worker dan host yang melapor. |
| `GET/POST /api/admin/content` | Filter seperti API publik, dengan status dan sampah sesuai izin. POST membuat konten dari `space`, tipe, slug, judul, body dan metadata. |
| `GET/PATCH/POST/DELETE /api/admin/content/:id` | Detail atau revisi. PATCH mengedit dan POST memindahkan status seperti `submit` atau `publish`. DELETE mengarsipkan. Perubahan memerlukan `expectedRevision`. |
| `GET/POST /api/admin/content/:id/revisions`, `POST /api/admin/content/:id/trash` | GET riwayat memakai cursor `before`. POST menyalin atau memulihkan revisi, membuang atau mengembalikan arsip dari sampah. Ketentuan versi tetap berlaku. |
| `GET/PUT/POST /api/admin/site` | Baca data dan riwayat, simpan konfigurasi situs, atau pulihkan snapshot ke versi baru. Gunakan `expectedVersion` untuk perubahan. |
| `GET/POST /api/admin/users` | Filter dan halaman, detail dengan `id`, serta tindakan akun dengan alasan. Akun pengendali tetap dilindungi. |
| `GET/PATCH /api/admin/reports`, `GET /api/admin/reports/:id/image` | Daftar terfilter, riwayat dan penanganan laporan; gambar bukti hanya untuk pengelola berizin. |
| `GET/POST/PATCH/DELETE /api/admin/media` | Daftar, unggah multipart `name`, `visibility`, `file` serta UUID `id` opsional untuk pengulangan hingga 2 MB, dan hapus menurut referensi. JPG, PNG, WebP, PDF, TXT dan CSV. Dokumen publik perlu `publicationChecked` pada unggah atau tinjauan melalui PATCH. |
| `GET/POST /api/admin/messages`, `POST /api/admin/notifications` | `page` atau `preview` berdasarkan UUID. Aksi `draft`, `template`, `removeTemplate`, `queue`, `send`, `cancel`, `retry`. Gunakan `requestId` stabil, dan `expectedUpdated` saat mengubah pekerjaan yang dibaca. Hasil `queued` masih menunggu worker. Endpoint notifications mencatat pengumuman langsung sesuai izin dan menerima UUID `id` untuk pengulangan identik. |
| `GET/PUT /api/admin/support`, `GET/PUT /api/admin/support/availability` | Aturan FAQ/jawaban, mode admin, zona IANA dan maksimal 28 rentang mingguan tanpa tumpang tindih. PUT ketersediaan memeriksa `version`. |
| `GET/POST /api/admin/support/conversations` | Halaman atau cursor seperti pengguna. UUID `postId` dan `version` untuk balasan, catatan internal, selesai atau buka kembali. |
| `GET/POST /api/admin/operations`, `GET /api/admin/operations/artifacts/:id` | `page` dan `backups` untuk daftar, `request=<uuid>` untuk memeriksa pengajuan sendiri setelah koneksi putus. POST menerima UUID, jenis operasi, konfirmasi, kata sandi dan ID artefak bila diperlukan. Unduhan membutuhkan MFA dan mount privat. |

Worker pesan dan operasi tidak mengakses endpoint admin melalui HTTP. Keduanya membaca antrean PostgreSQL dengan transaksi dan penguncian. Probe kesehatan dari host memakai loopback. Jadwal dan cara membaca log tersedia pada [panduan systemd](../ops/systemd/README.md).

## Pesanan pilot Madevi Services

Route ini tersedia pada pilot development loopback. Respons pesanan dan berkas memakai `private, no-store`. Akses peserta dibatasi pada pesanan sendiri. Panel memakai sesi pemilik dengan MFA.

| Metode dan route | Kontrak |
| --- | --- |
| `GET /api/services/orders?page=1` | Daftar pesanan dengan 20 entri per halaman. Pemilik melihat antrean pilot. |
| `POST /api/services/orders` | Pemesan mengirim `id` UUID dan `brief` sepanjang 20–4.000 karakter. Kirim lagi UUID dengan brief yang sama untuk memeriksa percobaan tidak pasti. |
| `GET /api/services/orders/:id` | Rincian privat, versi aktif, status, penawaran dan hingga 50 peristiwa terbaru. |
| `PATCH /api/services/orders/:id` | `action` dan `expectedVersion`. Pemilik memakai `analyze`, `quote` dengan `scope` dan `amount` rupiah, `start`, atau `revoke` dengan `note`. Pemesan memakai `accept_quote`, `approve_draft`, atau `request_changes` dengan `note`. Versi usang mendapat 409. |
| `GET/POST /api/services/orders/:id/files/:kind` | `kind` adalah `draft` atau `delivery`. POST pemilik memakai multipart `file` dan `expectedVersion`. GET memakai `version` untuk membaca draf WebP atau mengunduh hasil. Akses mengikuti pemilik pesanan, versi, status, masa berlaku hasil, dan pencabutan. |

[Uji dan batas pilot Services](pilot-services.md)

## Produk Madevi Shop

Gunakan API konten yang sudah ada dengan `space: "shop"`, `type: "shop_product"` dan `body.format: "shop.v1"`. Body menyimpan `description`, `merchant`, `link`, `linkState`, `imageAlt`, `imageCredit`, `imagePermitted`, `checkedOn`, `priceIdr` dan `availability`. Draf menerima tautan kosong. Saat diisi, URL harus HTTPS dengan nama domain dan tanpa kredensial. Status tautan menerima `active` atau `unavailable`. Status stok menerima `available`, `unavailable`, atau `unknown`. Harga rupiah memakai bilangan bulat atau `null`.

Gunakan satu UUID foto publik WebP dalam `metadata.mediaIds` dan kategori `produk-edukasi` atau `peralatan-belajar`. Pengajuan dan publikasi memberi 422 bila bidang wajib, tanggal yang sah atau konfirmasi hak publikasi belum lengkap. Penyimpanan foto dan publikasi mengikuti hak akses media serta alur revisi konten. [Panduan Shop](pilot-shop.md)
