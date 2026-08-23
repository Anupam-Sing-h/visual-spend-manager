# AuraSpend — Calendar-Centric Personal Expense Management PWA

**Canonical documentation version:** `v4.0-alpha` · **Status:** pre-development (Sprint 01 next)  
**Start here → [`alpha/roadmap/00_MASTER_ROADMAP.md`](alpha/roadmap/00_MASTER_ROADMAP.md)**

## Repository Map

| Folder | Role | Status |
| :--- | :--- | :--- |
| [`alpha/`](alpha/) | **CANONICAL** product & engineering truth: `PRD.md`, `TECH_STACK.md`, `DEVOPS.md`, `roadmap/` (Sprints 01–08) | ✔ Authoritative — load in every AI session |
| [`design/`](design/) | **Active** visual & QA references: `UI_DESIGN_SPEC.md`, `UI_VERIFICATION_CHECKLIST.md` | ✔ Authoritative for visuals/QA |
| [`stitch/`](stitch/) | Prototype screens (18 HTML + PNG), `manifest.json`, design-system tokens | ✔ Visual acceptance criteria only — never ships in build output |
| [`archive/`](archive/) | Frozen history of superseded documents | 🔒 Read-only — never loaded by AI sessions; internal links may be dead by design |

## Document Hierarchy (conflict resolution order)

1. `alpha/PRD.md` — what the product does
2. `alpha/TECH_STACK.md` — how it must be built (24 invariants)
3. `alpha/DEVOPS.md` — repo workflow, CI, security gates
4. `alpha/roadmap/SPRINT_*.md` — work orders with per-ticket verification
5. `design/*` + `stitch/*` — how it should look

## Working With AI Sessions

Open one fresh chat **per sprint**, paste the protocol from
[`alpha/roadmap/00_MASTER_ROADMAP.md` §3](alpha/roadmap/00_MASTER_ROADMAP.md),
and attach that sprint's file plus `@alpha/PRD.md` + `@alpha/TECH_STACK.md`.
A ticket is complete only when every item on its Verification checklist passes.
