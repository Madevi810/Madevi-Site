# Draf editorial Explore dan Tutorial

Kedua naskah memakai taksonomi yang tersedia dan siap dimasukkan melalui **Ruang Madevi** di panel pemilik. Arsip BM/BV asli belum tersedia di workspace ini. Identitas BM, pasangan BV Full/Clip, dan status **Selesai** menunggu pencocokan dan keputusan Ade. Pengujian penerbitan memakai PostgreSQL sintetis.

| Draf | Isian untuk panel | Berkas |
| --- | --- | --- |
| **Mengapa Benda Terapung atau Tenggelam?** | **Explore & Learn → Artikel Explore**, kategori **Fisika**. Tiga bagian isi memuat 794 kata. Ringkasan dan tiga sumber tersedia di metadata. Pindahkan setiap paragraf dengan satu baris kosong di antaranya. | [Naskah Explore](../database/seeds/explore-gaya-apung.json) |
| **Tinjau dan Pulihkan Versi Dokumen Latihan di LibreOffice Writer** | **Tutorial & Problem Solve → Tutorial terstruktur**, kategori **Keterampilan Digital**, kesulitan **Mudah**. Gejala, dua alat, lima langkah (9 menit), solusi, verifikasi dan tiga sumber. | [Naskah Tutorial](../database/seeds/tutorial-pulihkan-versi-writer.json) |

Gunakan slug dan ringkasan sesuai berkas. Rujukan dimasukkan satu baris per sumber dengan format `Judul | URL`. Saat membuat dari panel, UUID alat dan langkah dibuat otomatis dan dipertahankan pada revisi. Berkas JSON menyertakan UUID tetap untuk jalur API admin. Pilih **Simpan draf**, lalu **Revisi dan pratinjau** untuk membaca kembali. [Panduan panel](admin.md#terbitkan-dan-pulihkan-konten)

## Sumber dan aset

- OpenStax menjelaskan prinsip Archimedes, gaya apung dan perpindahan fluida. USGS menjelaskan perubahan massa jenis air menurut suhu dan zat terlarut. NOAA memberikan contoh perbandingan telur dalam air tawar dan air garam. Angka balok dua liter adalah contoh hitungan dengan massa jenis air tawar yang dibulatkan. [OpenStax](https://openstax.org/books/university-physics-volume-1/pages/14-4-archimedes-principle-and-buoyancy), [USGS](https://www.usgs.gov/water-science-school/science/water-density), [NOAA](https://www.noaa.gov/ocean/ll-eggs)
- Dokumentasi LibreOffice mencakup pembuatan, peninjauan dan penyimpanan dokumen, termasuk perilaku versi baca-saja dan riwayat saat **Save As**. Berkas latihan dibuat dari dua kalimat dalam naskah. Nama menu mengikuti antarmuka desktop berbahasa Inggris. [Versions](https://help.libreoffice.org/latest/en-US/text/shared/01/01190000.html), [New](https://help.libreoffice.org/latest/en-US/text/shared/01/01010000.html?DbPAR=WRITER), [Save As](https://help.libreoffice.org/latest/en-US/text/shared/01/01070000.html)
- Kedua draf memakai teks orisinal tanpa aset media atau berkas pihak ketiga. Ilustrasi Explore yang dapat disiapkan kemudian ialah diagram gaya pada balok tercelup sebagian. Tujuannya membedakan berat dan gaya apung. Usulan teks alternatifnya “Balok terapung dengan panah gaya apung ke atas dan panah berat ke bawah.” Catat pembuat, izin atau lisensi dan atribusi sebelum memasukkan diagram. Dokumentasi saat ini memakai tautan rujukan. Pengisian tab video mengikuti fasilitas yang tersedia dan aset yang sudah disetujui.

Pencarian PostgreSQL memakai judul. Contoh `benda terapung` menemukan draf Explore setelah terbit di lingkungan uji. Pencarian `massa jenis` hanya muncul bila frasa itu juga ada pada judul konten terbit. Kategori **Fisika** dapat dipakai sebagai filter. Perluasan pencarian ke ringkasan atau kategori mengikuti keputusan dan contoh kebutuhan yang disepakati.
