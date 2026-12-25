# Vethink Animation Kit

Sistem untuk membuat video Reels animasi 2D faceless (9:16, MP4 1080×1920, 30 fps) dari **voice-over + naskah**, dengan watermark @vethink.id di kiri atas, subtitle otomatis, dan end card berlogo.

## Isi paket
| Folder / file | Fungsi |
|---|---|
| `PROJECT_INSTRUCTIONS.md` | **Tempel ke "Instructions" Project Claude lain** (ini otaknya) |
| `STORYBOARD_TEMPLATE.md` | Format storyboard 6 babak yang dikirim ke Claude |
| `QA_CHECKLIST.md` | Cek visual dan isi sebelum dikirim |
| `UPGRADE_BACKLOG.md` | Daftar ide peningkatan detail animasi |
| `PROPS_INDEX.md` | Daftar props (mobil, oven, kulkas, bakteri, dst.) dari video lama |
| `lib/` | Mesin: `core.js` (tokoh, grup, chip, end card), `style.css` (animasi), runtime pemutar/render |
| `tools/` | `timing.py` `build.py` `sheet.py` `render.py` `encode.sh` |
| `examples/` | 3 contoh scenes.js lengkap (leptospirosis, pet hotel, daging Natal) |
| `projects/_template/` | Kerangka proyek baru |
| `assets/vethink-logo.png` | Logo end card (ganti bila perlu) |

## Cara pakai di Project Claude lain
1. Buat Project baru. Tempel isi `PROJECT_INSTRUCTIONS.md` ke kolom *Instructions*.
2. Unggah seluruh isi folder ini ke *Project knowledge* (atau unggah zip-nya lalu minta Claude mengekstrak).
3. Kirim: **audio mp3** + **naskah** (+ storyboard bila ada). Claude akan menjalankan alurnya dan mengirim MP4.
4. Memori Claude bersifat per-Project, jadi preferensi di Project ini tidak ikut. Semua aturan penting sudah ada di `PROJECT_INSTRUCTIONS.md`.

## Alur manual (bila dijalankan sendiri, butuh Python + Playwright Chromium + ffmpeg)
```
python tools/timing.py audio.mp3 naskah.txt          # awal tiap kalimat -> isi ST dan CP
cp -r projects/_template projects/video-baru          # lalu isi scenes.js, taruh audio.mp3
python tools/build.py projects/video-baru --title "Judul"
python tools/sheet.py projects/video-baru 1 5 10 15 20 25 30 35 40 45 50 55   # cek visual
python tools/render.py projects/video-baru 0 700      # lalu 700 1400, dst sampai DUR*30
tools/encode.sh projects/video-baru hasil.mp4
```
Kecepatan render sekitar 0,1–0,15 dtk/frame (video 70 dtk ≈ 6–8 menit total).

## Batasan jujur
- Gaya ilustrasi vektor 2D semi-realistis, bukan foto/3D.
- Pemetaan waktu kalimat dari jeda audio itu perkiraan; periksa kalimat terakhir dan jeda tanpa jeda yang jelas.
- Subtitle menimpa bagian bawah adegan (y ≥ 470); objek penting harus di atasnya.
