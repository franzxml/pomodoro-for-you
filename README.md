# Pomodoro for You

Timer Pomodoro berbahasa Indonesia untuk sesi fokus, istirahat, daftar tugas, dan statistik harian. Progres tersimpan di browser yang digunakan melalui IndexedDB.

## Jalankan di komputer Anda

Gunakan Node.js 24 dan npm.

    npm ci
    npm run dev

Buka [localhost:3000](http://localhost:3000). Pilih **Fokus**, **Istirahat Pendek**, atau **Istirahat Panjang**, lalu tekan **Mulai**. Tambahkan tugas dan sematkan tugas yang sedang dikerjakan. Pemilih tanggal menampilkan statistik hari sebelumnya.

Penyimpanan terikat pada profil browser dan alamat aplikasi. Untuk menghapus progres di browser ini, pilih **Reset data** lalu **Reset semua data**.

## Periksa perubahan

    npm run typecheck
    npm test
    npm run build
    npm exec -- playwright install chromium
    npm run test:e2e

Jalankan aplikasi hasil build dengan npm start. Service worker aktif pada build produksi, sehingga dashboard dapat dibuka kembali secara offline setelah pemuatan online pertama.

## Lisensi

Kode proyek tersedia di bawah [lisensi MIT](LICENSE) dengan hak cipta franzxml. Ikon disediakan oleh [Lucide](https://lucide.dev/license).
