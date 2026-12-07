# VIDEO + X PACKAGE — CMC Momentum & Whale Radar (DoraHacks, Build with CMC)

> Paket siap-pakai untuk perekaman video demo oleh USER (manusia) + post X dari
> `@outler99` + submit DoraHacks.
> Disusun dari `DEMO.md` + `submission/SUBMISSION.md` + `README.md` + `docs/API_PROOF.md`,
> disesuaikan dengan **status live yang terverifikasi pada 7 Des 2026 ~14:14 WIB**
> (server lokal `http://localhost:3000` sedang jalan, mode LIVE).
> **Jangan commit file ini tanpa perintah.** Tidak ada API key di dokumen ini.

Repo: https://github.com/feriyansyahlubis/cmc-momentum-whale-radar
HEAD lokal terverifikasi: `ef925f2` ("Fix live mode for CMC v3 endpoints").
Track: **Markets and Trading Tools** · Hashtag wajib: **#BuildwithCMC**

---

## 0. Status live terverifikasi (7 Des 2026 ~14:14 WIB) — baca dulu sebelum rekam

| Item | Status saat pengecekan |
|---|---|
| Server lokal `http://localhost:3000` | Jalan, `mode: "live"`, `hasKey: true` |
| Plan key (`/api/key-info`) | **Basic — 15.000 credits/bulan; terpakai 14, sisa 14.986** (bukan Startup) |
| Screener (`/api/screener`) | ✅ LIVE — data CMC asli |
| Market Overview (`/api/overview`: global-metrics + Fear & Greed + Altcoin Season) | ✅ LIVE — data CMC asli |
| Whale Flow (`/api/whale`) | ✅ LIVE — data CMC asli |
| Compare + Watchlist quotes (`/api/compare`, `/api/quotes`) | ✅ LIVE — data CMC asli |
| Whale Flows CEX (`/api/whale-flows`, DeFiLlama, tanpa key) | ✅ LIVE — bias agregat saat cek: ACCUMULATION (mild), total inflows 24h −$108,8 jt |
| Smart Money (`/api/smart-money`, Binance Web3 publik, tanpa key) | ✅ LIVE — tapi **0 sinyal aktif** saat cek (14 sinyal tercatat, semua non-aktif) |
| Gainers/Losers (`/api/movers`) | ⚠️ **SAMPLE berlabel** — CMC error 1006, HTTP 403: *"Your API Key subscription plan doesn't support this endpoint"* |
| Trending Now / Most Visited (`/api/trending`) | ⚠️ **SAMPLE berlabel** — CMC error 1006 yang sama |
| New Listings (`/api/new-listings`) | ⚠️ **SAMPLE berlabel** — CMC error 1006 yang sama |

**Artinya untuk video:** dashboard berjalan dalam mode **LIVE (badge `● LIVE MODE`)**,
tapi 3 panel — Gainers/Losers, Trending Now/Most Visited, New Listings — menampilkan
data sample yang **sudah berlabel jelas di UI**. Narasi WAJIB jujur soal ini (lihat
penyesuaian per segmen di bawah). Jangan pernah menyebut ketiga panel itu "live".

### ⚠️ KONFIRMASI DULU (jangan mengarang — tanyakan/cek sebelum rekam)

1. **Upgrade Startup belum aktif di key ini.** README menyebut registrasi DoraHacks
   meng-upgrade key ke tier Startup gratis (450.000 credits/bulan), tapi `/api/key-info`
   saat cek menunjukkan **Basic 15.000**. Konfirmasi: apakah upgrade Startup memang
   belum diproses / key yang dipakai bukan key yang terdaftar? Kalau Startup aktif
   sebelum rekam, ketiga endpoint 1006 di atas kemungkinan jadi live — **cek ulang
   `/api/movers`, `/api/trending`, `/api/new-listings` sesaat sebelum rekam** dan
   pakai skrip narasi yang sesuai (lihat kolom "Jika Startup aktif" di tiap segmen).
   Kalau tetap Basic, rekam dengan narasi "Basic + sample berlabel" di bawah.
2. **Panel Compare — SUDAH DIPERBAIKI & TERVERIFIKASI (update 7 Des 2026 ~14:20 WIB).**
   Penyebabnya ketemu: CMC v3 `quotes/latest?symbol=...` mengembalikan
   SEMUA token yang berbagi simbol (28 baris untuk BTC,ETH,SOL) dan kode lama
   mengambil baris TERAKHIR per simbol — BTC jadi "Big Titty Coin",
   ETH jadi "Bridged ETH (NEAR Intents)", SOL jadi "Solidify" (harga null).
   Perbaikan: `src/cmc.js` kini memetakan simbol ke ID CMC kanonis
   (BTC=1, ETH=1027, SOL=5426, + 25 koin besar lain, semua ID terverifikasi
   live) dan memanggil quotes berdasarkan ID; simbol di luar peta dipilih
   berdasarkan market cap terbesar. Verifikasi live:
   `GET /api/compare?symbols=BTC,ETH,SOL` → mode `live`, Bitcoin
   $48.013,21 · Ethereum $1.488,86 · Solana $61,86; `/api/quotes` juga
   benar (termasuk ZEC id 1437). **Segmen Compare (1:50–2:05) aman direkam
   apa adanya — tidak ada lagi peringatan untuk panel ini.**
3. **Smart Money 0 sinyal aktif saat cek.** Jumlah sinyal aktif bisa berubah tiap
   refresh. Saat rekam, sebutkan apa yang benar-benar terlihat di layar
   ("X sinyal aktif saat ini" / "tidak ada sinyal aktif saat ini") — jangan
   mengklaim angka dari pengecekan ini.
4. **URL deploy publik & link submission DoraHacks** — belum ada saat paket ini
   dibuat (lihat §3 dan §4). Video tetap bisa direkam dari `localhost:3000`;
   URL deploy hanya memengaruhi field form, bukan isi video.

---

## 1. CHECKLIST REKAMAN (dari DEMO.md, disesuaikan kondisi live)

### Persiapan (sebelum tekan record)

- [ ] Server jalan: dari folder repo, `npm install` (sekali saja) lalu
      `npm start` — key dibaca dari `.env` (`CMC_API_KEY`), **jangan pernah
      menampilkan isi `.env` atau key di layar / terminal selama rekam**.
- [ ] Buka http://localhost:3000 di browser, **tunggu satu siklus refresh penuh**
      (15 detik) sampai semua panel terisi.
- [ ] Cek cepat pra-rekam (30 detik, di terminal — aman ditampilkan, tidak ada key):
      `curl -s localhost:3000/api/status` (harus `mode: "live"`) dan
      `curl -s localhost:3000/api/key-info` (cek plan + sisa credits).
- [ ] Cek ulang tiga endpoint 1006: `curl -s localhost:3000/api/movers`,
      `curl -s localhost:3000/api/trending`, `curl -s localhost:3000/api/new-listings`
      — catat `mode`-nya (`"live"` atau `"demo"`) dan pakai narasi yang sesuai.
- [ ] Atur browser: dashboard lebar penuh (full width), zoom 100%, 1080p.
      Alat rekam: OBS / QuickTime / screen record browser. Tanpa musik latar;
      narasi bersih.
- [ ] Tutup tab/notifikasi lain yang bisa bocor ke layar (termasuk tab berisi key,
      email, atau chat pribadi).
- [ ] Siapkan terminal terpisah untuk segmen API Proof (perintah sudah disiapkan
      di segmen 3:20 — lihat bawah).

### Urutan rekam + yang harus terlihat (target total 2:00–3:35)

| Waktu | Layar | Lakukan / katakan | Penyesuaian vs DEMO.md (kondisi live saat ini) |
|---|---|---|---|
| 0:00–0:15 | Dashboard tampilan penuh, badge `● LIVE MODE` terlihat | "This is CMC Momentum and Whale Radar — a live crypto screener built on the CoinMarketCap API for the Build with CMC hackathon. Everything here refreshes every 15 seconds, straight from CMC." | **Hapus klaim keyless dari kalimat pembuka DEMO.md** — rekaman ini mode LIVE berkunci, bukan keyless. Sebutkan mode LIVE di 5 detik pertama. |
| 0:15–0:45 | Market Overview cards (total market cap, volume 24h, dominasi BTC/ETH, Fear & Greed, Altcoin Season) | Jelaskan tiap kartu + sumber datanya (global-metrics, fear-and-greed, altcoin-season). | ✅ Semua panel ini LIVE — narasi DEMO.md bisa dipakai apa adanya. |
| 0:45–1:15 | Gainers / Losers | Tunjukkan panel top gainers & losers 24h. | ⚠️ **Panel ini SAMPLE berlabel di plan Basic (error 1006).** Katakan jujur di kamera, contoh: *"On the free Basic plan this endpoint needs the Startup tier, so this panel currently shows clearly-labelled sample data — the screener itself is fully live."* **Jika Startup aktif:** pakai narasi asli DEMO.md ("from the trending gainers-losers endpoint"). |
| 1:15–1:50 | Volume-Spike Screener — inti demo | Ketik filter (mis. min 24h change 5%), klik Apply; ganti Sort ke Momentum; klik **Export CSV** dan tunjukkan file yang terunduh sebentar. Jelaskan spike score (volume 24h vs market cap + pertumbuhan volume) dan Momentum 0–100 (percentile 1h/24h/7d + volume change). | ✅ Screener LIVE penuh — narasi DEMO.md dipakai apa adanya. Pastikan kolom **Signal** (grade 4 faktor) dan **Flow** (tier) terlihat saat scroll tabel. |
| 1:50–2:05 | Whale Flow + Compare | Tunjukkan Whale Flow (uang terbesar yang bergerak). Di Compare ketik `BTC,ETH,SOL`, klik **Compare**. | ✅ Keduanya LIVE. **Compare sudah diperbaiki & terverifikasi live 7 Des ~14:20 WIB** (Bitcoin/Ethereum/Solana benar — lihat butir konfirmasi #2 di §0). Aman direkam apa adanya. |
| 2:05–2:45 | Trending Now / Most Visited, Whale Flows (CEX), Smart Money; kembali ke kolom Signal + Flow di screener | Jelaskan attention board, net exchange flows DeFiLlama (negatif = penarikan dari exchange, bias akumulasi — konfirmasi saja, bukan ajakan trade), Smart Money Binance Web3 (sinyal aktif dulu, exit rate = smart money sudah keluar atau belum). | ⚠️ **Trending Now / Most Visited = SAMPLE berlabel di Basic (error 1006)** — sampaikan seperti segmen Gainers/Losers. ✅ Whale Flows CEX dan Smart Money LIVE (tanpa key). Sebutkan jumlah sinyal aktif **sesuai yang tampil saat rekam** (0 saat cek — bisa berubah). |
| 2:45–3:00 | New Listings, lalu Watchlist: tambah `BTC`, threshold 2% | Tunjukkan radar new listings; tambah BTC ke watchlist dengan alert 2%. | ⚠️ **New Listings = SAMPLE berlabel di Basic** — sampaikan jujur. ✅ Watchlist/quotes LIVE. Alert log: tunjukkan entrinya **kalau ada**; kalau belum ada alert yang terpicu, katakan saja "alert akan masuk ke log ini saat BTC bergerak ≥2% dalam 1 jam" — jangan dipalsukan. |
| 3:00–3:20 | API Proof panel + terminal | Tunjukkan panel API Proof: daftar 10 endpoint + live call log (endpoint, mode, HTTP status, credits). Di terminal jalankan `curl -s localhost:3000/api/key-info`. | ✅ Aman ditampilkan — endpoint ini **tidak pernah mengembalikan key**. Yang terlihat: plan **Basic**, limit 15.000/bulan, credits terpakai/sisa. Sebutkan angkanya apa adanya; **jangan sebut "Startup"** kecuali `/api/key-info` saat rekam memang menunjukkan Startup. Call log akan memperlihatkan error 1006 pada 3 endpoint — itu BUKTI kejujuran mode, bukan cacat: tunjukkan dan jelaskan singkat. |
| 3:20–3:35 | Kembali ke dashboard penuh; countdown 15 detik berdetak + satu refresh | Penutup: "That's it — a screener that answers in five seconds which coins are moving and why. Repo and README are on GitHub, link in the submission. Thanks — #BuildwithCMC." | ✅ Pakai narasi DEMO.md apa adanya. |

### Shot list — centang sebelum upload

- [ ] Badge `● LIVE MODE` terlihat dalam 5 detik pertama (bukan `LIVE · KEYLESS` —
      rekaman ini mode live berkunci; kalau ternyata rekam tanpa key, ubah narasi
      ke mode keyless dan sebutkan jelas di kamera).
- [ ] Minimal satu auto-refresh terlihat (countdown mencapai 0, jam "Updated …" berubah).
- [ ] Klik Export CSV + file unduhan ditunjukkan sebentar.
- [ ] Whale Flow + Compare (`BTC,ETH,SOL`) terlihat sebentar.
- [ ] Watchlist: tambah `BTC` threshold 2% terlihat; entri alert log **hanya
      kalau memang ada** (jangan dipalsukan).
- [ ] Panel API Proof: live call log terlihat; terminal `curl` ke `/api/key-info`
      menunjukkan plan/credits (key tidak pernah tampil — aman).
- [ ] Kejujuran mode: di segmen Gainers/Losers, Trending, dan New Listings,
      narasi menyebutkan bahwa panel tersebut sample berlabel di plan Basic
      (atau, jika Startup aktif saat rekam, narasi live dipakai — konsisten
      dengan yang tampil di layar).
- [ ] Total durasi 2:00–3:35. Tidak ada key, email, atau tab pribadi yang
      bocor ke layar. Tidak ada musik latar (tidak wajib).

### Setelah rekam

1. Upload ke **YouTube (unlisted boleh)** atau sebagai video X.
2. Post di X dari **@outler99** (draf di §2).
3. Tempel URL post X ke form submission DoraHacks (wajib).
4. Submit DoraHacks **paling lambat 9 Des 2026 ~21:00 WIB**
   (deadline keras: 9 Des 23:59 UTC = **10 Des 06:59 WIB**).

---

## 2. DRAF POST X — dari akun @outler99

Wajib memuat: link submission DoraHacks + video demo + hashtag **#BuildwithCMC**.
`[LINK SUBMISSION]` dan `[LINK VIDEO]` adalah placeholder — **jangan diganti dengan
URL karangan**; isi dengan URL asli setelah video diupload dan submission dibuat.

### Draf utama (pakai ini)

> Live crypto screener that answers in 5 seconds which coins are moving — and why. 📈🐋
>
> CMC Momentum & Whale Radar: volume-spike screener, Momentum Score 0–100, whale flows, smart-money signals & watchlist alerts — all on the CoinMarketCap API, refreshing every 15s.
>
> 🎥 Demo: [LINK VIDEO]
> 🏆 Submission: [LINK SUBMISSION]
>
> #BuildwithCMC

Catatan: hitung ulang panjang sebelum posting — bila melebihi batas X, potong
kalimat kedua (bukan link dan bukan hashtag).

### Alternatif singkat

> Which coins are moving right now — and why? CMC Momentum & Whale Radar screens volume spikes, momentum & whale flows live from the CoinMarketCap API. 🐋📈
>
> 🎥 [LINK VIDEO]
> 🏆 [LINK SUBMISSION]
>
> #BuildwithCMC

### Checklist sebelum posting

- [ ] Video sudah diupload (YouTube unlisted / video X) — salin URL aslinya ke `[LINK VIDEO]`.
- [ ] Submission DoraHacks sudah dibuat (draf) — salin URL submission ke `[LINK SUBMISSION]`.
- [ ] Hashtag `#BuildwithCMC` ada. Akun pengirim: **@outler99**.
- [ ] Setelah posting, salin URL post X → tempel ke form submission DoraHacks (field wajib).

---

## 3. CHECKLIST FORM SUBMIT DORAHACKS

Target submit: **9 Des 2026 ~21:00 WIB**. Deadline keras: **9 Des 23:59 UTC = 10 Des 06:59 WIB**.
Registrasi DoraHacks sudah selesai oleh user. Event: **Build with CMC: API Hackathon, Round 2**.

| Field (perkiraan form DoraHacks) | Nilai yang dimasukkan | Status |
|---|---|---|
| Project / Build name | `CMC Momentum & Whale Radar` | ✅ Siap |
| Track | `Markets and Trading Tools` | ✅ Siap |
| Project description | Teks di `submission/SUBMISSION.md` § "Project description (for the form)" (screener live, 3 mode jujur live/keyless/demo, refresh 15 detik, API Proof panel, key tidak pernah ke browser) | ✅ Siap — salin dari file itu |
| GitHub repo URL | https://github.com/feriyansyahlubis/cmc-momentum-whale-radar | ✅ Siap (publik, HEAD `ef925f2`) |
| Endpoints used | 10 endpoint CMC di `submission/SUBMISSION.md` + README (gainers-losers, listings/latest v3, quotes/latest v3, listings/new, trending/latest, trending/most-visited, global-metrics, fear-and-greed, altcoin-season-index, key/info) + 2 feed publik (DeFiLlama `/cexs`, Binance Web3 smart-money) | ✅ Siap |
| API feedback / what the API made possible & limitations | Teks di `submission/SUBMISSION.md` § "What the API made possible — and where it limited us" (termasuk error 1006 plan Basic pada trending/gainers-losers/listings-new) | ✅ Siap |
| Demo URL (deployed app) | `[LINK DEPLOY]` — Vercel (`vercel.json` siap) atau Render (`render.yaml` siap); set `CMC_API_KEY` di hosting untuk mode live penuh, atau tanpa key tetap jalan keyless | ⏳ **MENUNGGU — deploy publik belum dilakukan (langkah manusia)** |
| Demo video URL | `[LINK VIDEO]` — YouTube unlisted / video X, dari rekaman §1 | ⏳ **MENUNGGU — video belum direkam/diupload** |
| X post URL | `[LINK POST X]` — post @outler99 dari §2 (wajib di form) | ⏳ **MENUNGGU — posting setelah video + submission draf ada** |
| Submission URL (untuk draf X) | `[LINK SUBMISSION]` — URL submission DoraHacks setelah dibuat | ⏳ **MENUNGGU — dibuat saat submit** |
| Team / contact | Akun DoraHacks user (email `feriyansyahlubis2000@gmail.com` — sesuai catatan registrasi); kontak Telegram @NamakuTakPenting / Discord feri8702 bila diminta form | ✅ Siap (verifikasi saat isi form) |

### Urutan kerja yang benar (agar tidak ada link yang mengarang)

1. **Deploy publik** (Vercel/Render) → dapat `[LINK DEPLOY]`.
2. **Rekam video** (§1, dari localhost — tidak tergantung deploy) → upload → `[LINK VIDEO]`.
3. **Buat draf submission** DoraHacks, isi semua field yang sudah siap + `[LINK DEPLOY]` + `[LINK VIDEO]`.
4. **Post X** (§2) dengan `[LINK SUBMISSION]` dari draf + `[LINK VIDEO]` → `[LINK POST X]`.
5. Tempel `[LINK POST X]` ke form → **submit sebelum 9 Des ~21:00 WIB**.

---

## 4. ITEM YANG MASIH MENUNGGU INPUT / KEPUTUSAN USER

1. **Keputusan mode rekam (sebelum rekam):** tetap Basic (3 panel sample berlabel,
   narasi jujur seperti §1) atau urus dulu upgrade Startup agar semua panel live?
   — Perlu dicek status upgrade Startup di dashboard CMC / registrasi DoraHacks.
2. **Deploy publik:** pilih Vercel atau Render + siapa yang men-deploy
   (butuh akun hosting manusia) + apakah `CMC_API_KEY` di-set di hosting.
3. **Rekaman video:** user merekam sendiri mengikuti §1 (agen tidak merekam).
4. **Upload video:** YouTube unlisted atau video X — putuskan saat upload.
5. **Link asli** `[LINK SUBMISSION]`, `[LINK VIDEO]`, `[LINK POST X]`, `[LINK DEPLOY]`
   — semuanya placeholder sampai langkah di §3 selesai.
6. ~~**Verifikasi Compare** (butir konfirmasi #2 di §0) sebelum segmen Compare direkam.~~
   **SELESAI 7 Des ~14:20 WIB** — bug Compare diperbaiki (ID CMC) + terverifikasi
   live; segmen Compare aman direkam.
7. **Cek ulang status live sesaat sebelum rekam** — angka (credits, sinyal aktif,
   bias whale flow) berubah tiap waktu; yang di §0 adalah potret 7 Des ~14:14 WIB,
   bukan angka untuk dibacakan mentah-mentah di video.
