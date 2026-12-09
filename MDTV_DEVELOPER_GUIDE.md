# 📚 BUKU PANDUAN MASTER DEVELOPER (ENCYCLOPEDIA)

Selamat datang di "Buku Pintar Master" untuk source code **MDTV (Micro-Drama TV)** dan **AI Studio**. Dokumen ini ditulis dengan level kerincian tertinggi *(Extremely Detailed)*. Setiap sudut, file, dan folder aplikasi telah dipetakan di sini.

Jika Anda mendelegasikan proyek ini ke karyawan atau developer baru, mereka **wajib** memahami peta arsitektur ini agar tidak tersesat di dalam sistem *Super-App* yang sangat luas ini.

---

## 📁 BAB 1: PETA UI / TAMPILAN (Folder `public/`)
Semua kode yang mengatur "Wajah" aplikasi (apa yang dilihat dan diklik oleh pengguna) berada murni di dalam folder `public/`. Kita menggunakan HTML dan Vanilla JavaScript agar aplikasi bisa dimuat seketika tanpa *loading* berat.

### 📱 1. Ekosistem MDTV (Aplikasi Utama)
* **`app.html`** : File HTML paling krusial. Ini adalah layar utama aplikasi MDTV di HP pengguna. Di sinilah letak pemutar video vertikal (Reel), tab Beranda, tab Hadiah, dan Profil.
* **`js/app.js`** : Otak dari `app.html`. File JS ini menangani *swipe* video (scroll atas/bawah), logika memutar/jeda video otomatis, menghitung detik tontonan (*Watch Time*), dan menampilkan *pop-up* koin.
* **`admin.html`** : Dashboard rahasia khusus Pemilik. Di sini Anda bisa melihat laporan keuangan, menyetujui pencairan dana (*withdraw*), mengirim *Push Notification*, memblokir *user*, dan mengunggah drama baru.

### 🎬 2. Ekosistem Movies (Bioskop Layar Tancap)
* **`movie.html`** : Pemutar video horizontal (landscape) untuk film-film panjang berdurasi 1-2 jam. Dilengkapi resolusi HD dan kontrol ala Netflix.
* **`admin-movie.html`** : Halaman Admin khusus untuk mengunggah dan mengatur daftar film layar lebar.

### 🤖 3. Ekosistem AI Studio (Studio Produksi AI)
* **`ai-studio.html`** : UI Aplikasi Utama AI Studio. Tempat pengguna memasukkan *Prompt* (perintah) untuk men-generate Naskah, Karakter, Latar Belakang (Lokasi), dan Aset. Di dalam kode file ini terdapat logika **Injeksi Kata Kunci Rahasia** agar gambar (terutama benda/aset) tidak terpotong (menggunakan perintah *'Concept art reference sheet... plain white background'*).
* **Varian AI Studio:** `ai-studio-action.html`, `ai-studio-utf8.html`, `ai-studio2.html` adalah eksperimen antarmuka atau varian cadangan.
* **`ai-admin.html`** : Dashboard Admin khusus AI. Tempat mengawasi statistik penggunaan token (koin AI) dari seluruh pengguna.

### ⚙️ 4. File Pendukung & Sistem
* **`firebase-messaging-sw.js`** : *Service Worker*. File yang bekerja di balik layar (meski browser ditutup) untuk menangkap dan memunculkan *Push Notification* di layar HP.
* **`privacy.html`** & **`dmca.html`** : Halaman legalitas (Kebijakan Privasi & Hak Cipta) wajib untuk kelolosan Google Play Store.
* **`ad.html`** & **`ad-slot.html`** : Halaman khusus untuk merender (menampilkan) iklan banner atau AdSense.

---

## ⚙️ BAB 2: PETA BACKEND API (Folder `app/api/`)
Folder `app/api/` adalah otak dari seluruh aplikasi. Dibangun menggunakan **Next.js (App Router)**. Terdapat 18 folder utama pembentuk ekosistem! Berikut adalah daftarnya:

### 💼 1. API Khusus Admin (`/app/api/admin/`)
Terdapat 18 sub-folder di dalam Admin. Yang paling krusial:
* `/admin/upload/` & `/admin/r2/`: Mengurus penyimpanan video ke server / Cloud CDN (BunnyCDN/Cloudflare R2).
* `/admin/notifications/`: Mengirim *broadcast* notifikasi ke semua HP pengguna.
* `/admin/rewards/` & `/admin/referral-claims/`: Menyetujui atau menolak pencairan uang (DANA/OVO) milik pengguna.
* `/admin/finance/` & `/admin/vip/`: Melihat laporan pemasukan uang dari orang yang berlangganan VIP.

### 🎯 2. Algoritma & Logika Pemutar
* **`/foryou/`** : Mesin Algoritma FYP. Ini yang memutuskan video apa yang muncul saat user membuka aplikasi. Komposisinya: 50% selera user (genre), 30% trending, 20% acak.
* **`/interactions/`** : Mencatat aktivitas pengguna setiap detiknya (mencatat Like, Simpan, durasi tontonan).
* **`/movies/`** : API khusus untuk menarik daftar dan data film layar lebar.

### 💰 3. Sistem Bisnis & Monetisasi
* **`/ads/`** & **`/vast/`** : Logika periklanan. Menentukan kapan iklan video (VAST) atau AdMob harus muncul (misal: "tonton iklan untuk membuka episode 4").
* **`/payment/`** & **`/webhook/`** : Gerbang Pembayaran Otomatis. Jika pengguna membeli paket VIP, `/payment` membuat tagihan, dan `/webhook` menunggu konfirmasi lunas dari pihak Bank (seperti Midtrans/Duitku) untuk otomatis mengaktifkan VIP.
* **`/referral/`** : Sistem Ajak Teman. Melacak (tracking) siapa mengundang siapa, dan memberikan koin bonus.
* **`/rewards/`** : Sistem Misi. Menghitung koin pengguna dari Daily Check-in dan pencapaian menit menonton.

### 🔧 4. Sistem Pendukung & AI
* **`/ai-studio/`** : Tempat menampung koneksi rahasia ke Google LLM (Gemini API) untuk membuat teks naskah dan gambar.
* **`/cron/`** : *Automated Scheduler*. File di dalamnya (`checkin-reminder/route.ts`) bertugas mengirim pengingat otomatis tiap malam. **(Wajib di-trigger eksternal via cron-job.org atau server)**.
* **`/og-proxy/`** & **`/proxy-image/`** : Sangat krusial! Ini digunakan untuk membobol sistem pertahanan 403 Forbidden (CORS) dari server gambar luar agar gambar posternya tetap bisa dimunculkan di notifikasi atau aplikasi pengguna.
* **`/auth/`** : Sistem pendaftaran, login, dan validasi sesi pengguna.
* **`/user/`** : Mengambil data pribadi pengguna, sejarah tontonan, dan bookmark (tonton nanti).
* **`/settings/`** : Mengambil pengaturan global dari admin (seperti status maintenance, versi aplikasi, dll).
* **`/ping/`** : Cek kesehatan server (jika dipanggil balas "pong").

---

## 🗄️ BAB 3: PETA DATABASE (File `app/db/schema.ts`)
Seluruh penyimpanan data aplikasi bertumpu pada **SQLite** (`sqlite.db`) yang skemanya ditulis di dalam `app/db/schema.ts`. 

Tabel yang sering dimodifikasi:
1. `users` (Informasi saldo dompet pengguna, sisa token AI, status VIP).
2. `dramas`, `episodes`, `movies` (Pusat konten video).
3. `userInteractions` (Merekam jejak kebiasaan pengguna).
4. `rewardClaims` & `referrals` (Catatan pencairan uang dan asal pendaftaran).
5. `transactions` (Bukti struk orang langganan VIP).

*(Aturan Baku: Setiap penambahan tabel atau kolom baru di `schema.ts`, developer wajib menjalankan `npx drizzle-kit push:sqlite` di terminal)*.

---

## 🚀 BAB 4: SOP TROUBLESHOOTING (CARA MENCARI SUMBER ERROR)

Jika terjadi *bug*, jangan panik. Ikuti pola detektif ini:

**Skenario 1: "Gambar poster Drama atau Notifikasi tidak muncul (Terpotong / Error 403)!"**
* **Penyebab:** Server tempat gambar disimpan (misal BunnyCDN) menolak permintaan langsung dari aplikasi (masalah CORS).
* **Solusi:** Gunakan trik di `/app/api/og-proxy/`. Bungkus link gambar asli ke dalam URL proxy Anda. Cek juga pengaturan URL *click_action* di `admin/notifications/send/route.ts`.

**Skenario 2: "User komplain VIP-nya tidak langsung aktif padahal sudah bayar lunas!"**
* **Penyebab:** Komunikasi API dari pihak Bank/Midtrans terputus atau gagal dibaca oleh aplikasi.
* **Solusi:** Buka folder `/app/api/webhook/`. Pastikan skrip di sana sukses membaca status "Settlement/Sukses" dari Bank, dan mengeksekusi *update* tabel `users` untuk mengubah kolom `isVIP` menjadi `true`.

**Skenario 3: "Aplikasi AI Studio merender gambar HP yang terpotong jarinya!"**
* **Penyebab:** Instruksi (*Prompt*) AI terlalu bebas.
* **Solusi:** Buka `public/ai-studio.html`, cari fungsi `generateAgnesImage`. Perkuat *hidden prompt* di dalamnya menjadi *"Macro photography of the object ONLY, plain solid white background, NO HUMANS, NO HANDS, completely isolated"*.

**Skenario 4: "Video berhenti memutar secara otomatis saat digeser (swipe)!"**
* **Penyebab:** Skrip pemutar di browser pengguna bentrok.
* **Solusi:** Buka `public/js/app.js`. Cari fungsi `IntersectionObserver` atau `playVideo()`. Pastikan video sebelumnya di-*pause* sebelum video baru di-*play*.

---
**Pesan Penutup Untuk Tim IT Masa Depan:**
*Aplikasi ini telah dirancang dengan performa tingkat tinggi menggunakan Vanilla JS dan SQLite. Jaga agar kodenya tetap ringan, bersih, dan berfokus pada kecepatan muat (Load Time). Selamat bekerja!* 
*(Dokumen Master - Dibuat oleh AI Assistant 2026).*ijaga ketat dan terus perbarui apabila terdapat sistem inti yang baru ditambahkan.*
