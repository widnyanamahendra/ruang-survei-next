# RuangSurvei (Next.js + Tailwind + Supabase)

## Jalankan lokal

1. Install Node.js 20.9 atau lebih baru.
2. Salin `.env.example` menjadi `.env.local`, lalu isi URL dan anon/publishable key dari proyek Supabase.
3. Jalankan `npm install` kemudian `npm run dev`.
4. Buka http://localhost:3000.

Login dan pendaftaran menggunakan Supabase Auth. Survei dan jawaban disimpan pada database Supabase. Link publik dapat diisi tanpa login; pemilik survei melihat respons lengkap di dashboard. Tautan **Hasil publik** membagikan ringkasan anonim untuk pilihan/skala. Jawaban teks bebas hanya dapat dilihat pemilik survei.

## Siapkan database Supabase

1. Buka **Supabase Dashboard → SQL Editor** pada proyek yang URL dan publishable/anon key-nya sudah ada di `.env.local`.
2. Buka `supabase/migrations/20261207000100_ruang_surveys.sql`, salin seluruh isinya ke SQL Editor, lalu tekan **Run**. Migration membuat tabel survei/respons, mengaktifkan Row Level Security (RLS), dan membuat fungsi ringkasan publik.
3. Jalankan `npm run dev` lalu masuk dengan akun Supabase.
4. Data survei demo lama dari browser akan diimpor otomatis saat tabel survei untuk akun tersebut masih kosong. Respons lama yang hanya memiliki penghitung tanpa isi jawaban tidak dapat dipulihkan.

## Alur berbagi

1. Buat survei dengan minimal satu pertanyaan lalu tekan **Terbitkan**.
2. Di **Survei saya**, klik **Bagikan** lalu kirim tautan yang disalin kepada responden. Mereka dapat mengisi tanpa akun.
3. Klik **Hasil** untuk melihat jawaban di dashboard pemilik, atau **Hasil publik** untuk menyalin tautan ringkasan anonim.

Tabel survei dan respons dilindungi RLS: pemilik mengelola surveinya, sedangkan pengunjung anonim hanya dapat membaca survei aktif, membaca metadata survei tertutup yang membagikan hasil, dan mengirim jawaban untuk survei aktif. Jangan pernah menaruh `service_role` key di variabel `NEXT_PUBLIC_*` atau di browser. Profil tambahan dan preferensi belum disimpan ke database.

