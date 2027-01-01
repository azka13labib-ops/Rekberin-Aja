# RekberFlow — Master Product & Engineering Documentation Pack

Direktori ini berisi paket spesifikasi lengkap standar industri untuk **RekberFlow** (*Automated Link-Based Escrow / Rekber & Midman Otomatis*). Disusun secara modular agar mudah dibaca oleh Product, Frontend/Backend Engineer, QA, maupun AI Coding Assistant di VS Code.

## Struktur Folder & Navigasi Dokumen

```text
rekberflow/
├── README.md                                   # Panduan navigasi dokumentasi (file ini)
├── AGENTS.md                                   # Guardrail wajib untuk developer & AI Coding Assistant
└── docs/
    ├── 00-overview/
    │   ├── 01-PRD.md                           # Master Product Requirements Document (7 bagian standar)
    │   └── 02-GLOSSARY.md                      # Kamus istilah fintech, escrow, akuntansi, & game trading
    ├── 01-product/
    │   ├── 01-USER_STORIES_AND_FLOWS.md        # User Stories (Gherkin AC) & Mermaid Sequence Flows
    │   ├── 02-BUSINESS_RULES.md                # Tarif all-in, split fee, limit, hold anti-HB, SLA, & legalitas
    │   └── 03-UI_UX_SPEC.md                    # Wireframe teks, matriks state layar, checklist, & error states
    ├── 02-engineering/
    │   ├── 01-SYSTEM_ARCHITECTURE.md           # Topologi cloud, strict state machine, concurrency, & cron
    │   ├── 02-DATABASE_AND_ERD.md              # ERD Mermaid, data dictionary, index, trigger, RLS, & RPC
    │   ├── 03-LEDGER_ACCOUNTING.md             # Double-entry bookkeeping, T-accounts, & query rekonsiliasi
    │   └── 04-API_CONTRACTS.md                 # Kontrak REST API lengkap (JSON, auth, rate limit, error codes)
    ├── 03-security-qa/
    │   ├── 01-SECURITY_AND_THREAT_MODEL.md     # Threat model STRIDE, anti-double-payout, HMAC, & blacklist
    │   └── 02-QA_TEST_PLAN.md                  # 13 kasus uji unit, integrasi, concurrency, & UAT E2E
    └── 04-delivery/
        ├── 01-ROADMAP_AND_MILESTONES.md        # Rencana eksekusi 3 fase, WBS mingguan, & Definition of Done
        └── 02-OPS_AND_DISPUTE_RUNBOOK.md       # SOP mediasi sengketa akun game, retry payout, & incident response
```

## Rekomendasi di VS Code
1. Instal ekstensi **Markdown Preview Mermaid Support** agar seluruh diagram (`sequenceDiagram`, `stateDiagram`, `erDiagram`) langsung ter-render.
2. Saat memakai AI coding assistant, referensikan dokumen spesifik per tugas (misal `AGENTS.md` + `docs/02-engineering/04-API_CONTRACTS.md` saat menulis API Route).
