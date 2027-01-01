### DESIGN DIRECTIVE — ANTI-AI-SLOP FINTECH UI (REKBERFLOW)

Terapkan seluruh aturan desain di bawah ini untuk SEMUA halaman (`/`, `/auth`, `/dashboard`, `/settings/payout`, `/tx/[code]`, `/admin`). Target kualitas visual: setara **Linear, Stripe, Vercel, dan Mercury** — presisi, dingin, tegas, dan langsung terasa dapat dipercaya untuk urusan uang.

---

#### 1. DAFTAR LARANGAN KERAS (STRICTLY NO AI SLOP)
Dilarang keras menggunakan elemen-elemen klise hasil generate AI berikut:
- ❌ **NO Neon Glow & Blur Orbs:** Dilarang menaruh lingkaran cahaya `blur-3xl`, `bg-emerald-500/20` melayang di belakang kartu, atau *ambient glow* norak.
- ❌ **NO Generic Gradients:** Dilarang pakai gradasi ungu/biru/cyan (`from-purple-500 to-blue-500`), *gradient text* di judul utama, atau tombol bergradasi.
- ❌ **NO Sparkles / Emoji Spam:** Dilarang memakai ikon `<Sparkles />`, emoji roket/api/perisai di heading, atau pill badge klise seperti *"✨ Next-Gen Automated Platform"*.
- ❌ **NO Cookie-Cutter SaaS Hero:** Dilarang membuat hero rata tengah dengan 3 kartu fitur sejajar ber-ikon di dalam kotak warna-warni di bawahnya.
- ❌ **NO Bubbly Radius:** Dilarang memakai `rounded-2xl` / `rounded-3xl` berlebihan. Fintech yang serius pakai sudut tajam dan presisi (`rounded-md` / `rounded-lg`, maks `rounded-xl` untuk container besar).
- ❌ **NO Heavy Drop Shadows:** Jangan pakai `shadow-xl shadow-emerald-500/20`. Gunakan pemisahan lapisan lewat perbedaan warna *surface* dan garis tipis `1px` (*hairline border*).

---

#### 2. ARAH ESTETIKA & PALET WARNA (SWISS-INDUSTRIAL DARK)
Gunakan sistem warna monokrom arsitektural dengan **satu warna aksen fungsional** yang sangat hemat:

- **Surface Hierarchy (4 lapis tegas):**
  - Canvas utama: `#0A0A0B`
  - Surface / Panel: `#111113`
  - Elevated / Input / Hover: `#18181B`
  - Hairline Border: `1px solid #222225` (hover/aktif: `#34343A`)
- **Typography Colors:**
  - Primary Text: `#F4F4F5` (putih bersih, bukan `#FFFFFF` yang menusuk)
  - Secondary Text: `#A1A1AA`
  - Muted / Metadata: `#71717A`
- **Primary CTA:**
  - Tombol utama gunakan **High-Contrast Monochrome** (`bg-[#F4F4F5] text-[#0A0A0B] hover:bg-white`) untuk aksi umum, atau **Solid Emerald Matte** (`bg-[#10B981] text-[#052E16] hover:bg-[#34D399]`) **khusus** untuk aksi finalisasi uang (*Bayar*, *Done & Cairkan*).
- **Semantic Status Colors (hanya muncul di badge status, dot indikator, dan alert):**
  - `PENDING_PAYMENT`: `#A1A1AA` (Neutral Zinc)
  - `FUNDED` / `COMPLETED`: `#10B981` (Muted Emerald)
  - `DELIVERED`: `#3B82F6` (Steel Blue)
  - `DISPUTED` / `FAILED`: `#EF4444` (Alert Red)
  - `HOLD / WARNING`: `#F59E0B` (Amber)

---

#### 3. TIPOGRAFI & DISIPLIN ANGKA
- **Font Pairing (via `next/font/google`):**
  - UI & Heading: **`Plus Jakarta Sans`** atau **`Geist`** (tracking rapat `-0.025em` untuk heading, `font-medium` / `font-semibold` — hindari `font-extrabold` berlebihan).
  - Data Finansial, Kode Room (`RF-8X92KP`), Timestamp, Status Code, & Ledger: **`JetBrains Mono`** atau **`Geist Mono`**.
- **Aturan Angka Wajib:**
  - Setiap nominal Rupiah, hitungan mundur (*countdown*), dan angka tabel **wajib** memakai class `tabular-nums` dan `font-mono` agar seluruh digit sejajar vertikal layaknya terminal perbankan.
- **Micro-labels:** Label metadata gunakan `text-[11px] uppercase tracking-[0.08em] text-zinc-500 font-medium`.

---

#### 4. STRUKTUR LAYOUT PER HALAMAN (UTILITY-FIRST, BUKAN BROSUR)
1. **Landing & Room Builder (`/`):**
   - Hilangkan *fluff* pemasaran panjang. Di *above-the-fold*, langsung tampilkan **Asymmetric Split Layout (12 kolom)**:
     - **Kiri (5 kolom):** Headline tajam 2 baris, subteks 1 kalimat padat, lalu **Live Escrow Flow Preview** (diagram status ringkas ala struk/ledger yang langsung berubah mengikuti input form di kanan) + satu baris indikator keamanan minimalis (`Double-Entry Ledger · Immutable Log · Auto-Release 24h`).
     - **Kanan (7 kolom):** Form Buat Room Transaksi yang fungsional dengan *segmented control* tegas untuk `Penanggung Biaya (Buyer / Seller / Split)` dan rincian struk (*receipt breakdown*) bergaya garis putus-putus halus `border-dashed border-zinc-800`.
   - Banner Sandbox ditaruh sebagai *top utility bar* super tipis (`h-8`, teks monospace `11px`, border bawah `1px`), bukan kotak kuning norak.

2. **Transaction Room (`/tx/[code]`) — Pusat Produk:**
   - Rancang seperti **Financial Deal Room / Escrow Terminal**, bukan halaman blog:
     - **Top Bar:** Kode transaksi monospace (`RF-8X92KP`) dengan tombol copy 1-klik, status pill dot tajam, dan *stepper* horizontal minimalis (garis `1px` tipis, angka `01`–`04`).
     - **Panel Kiri (Sticky Receipt & Control Deck):** Rincian angka bergaya struk akuntansi, countdown monospace, dan panel aksi yang kontekstual. Untuk **Checklist Serah Terima Buyer**, buat kartu ber-border tegas dengan 3 *custom checkbox* taktil; tombol **Done & Cairkan** harus terlihat terkunci secara visual (ikon gembok + progress `0/3`, `1/3`, `3/3`) sebelum semua tercentang.
     - **Panel Kanan (Immutable Audit Log & Chat):** Tampilan menyerupai *audit timeline* (mirip GitHub Issue / Linear Activity). Pesan sistem (`is_system_log = true`) tampil sebagai baris log vertikal tipis bertimestamp monospace, bukan balon chat hijau besar. Di bawah input chat, beri catatan tipis: `Append-only audit log — pesan & lampiran tidak dapat diubah atau dihapus`.

3. **Dashboard (`/dashboard`) & Admin Center (`/admin`):**
   - Gunakan **dense data table** yang bersih (row height `48px`, hover `#141417`, angka rata kanan `tabular-nums`, status badge seragam).
   - Di `/admin`, tampilkan **Ledger Reconciliation Strip** di bagian atas (3 metrik datar dipisah garis vertikal `divide-x divide-zinc-800`: *Active Escrow Pool*, *Open Disputes*, *Ledger Variance: Rp0*).

---

#### 5. MICRO-INTERACTIONS, IKON & DETAIL KERAJINAN
- **Ikon:** Gunakan `lucide-react` dengan `strokeWidth={1.5}` seragam dan ukuran proporsional (`14px`–`16px`). Jangan pernah membungkus ikon dalam kotak warna pastel berukuran besar.
- **Transisi:** Cepat, kering, dan presisi (`transition-colors duration-150 ease-out`). Tanpa animasi *bounce*, *pulse* berlebihan, atau *floating*.
- **Empty & Loading States:** Gunakan *skeleton* monokrom halus (`bg-zinc-900`) yang persis mengikuti bentuk tabel/struk, dan *empty state* teknis yang ringkas (1 baris penjelasan + 1 tombol aksi jelas).
- **Focus & Keyboard UX:** Fokus input gunakan `focus:border-zinc-500 focus:outline-none` (hindari *default blue ring* browser yang tebal).

Terapkan sistem desain ini secara konsisten di `globals.css`, `layout.tsx`, dan seluruh komponen UI pada Fase 3.