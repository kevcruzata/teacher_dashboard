# Teacher Dashboard PH — Product Requirements Document

| Field | Value |
| --- | --- |
| Status | Draft v0.1 |
| Owner | Kevin (solo developer / learner) |
| Last updated | 2026-11-29 |
| Repo | `teacher_dashboard_ph` |
| Scope of this doc | Product + technical requirements. **No application code yet.** |

---

## Table of Contents

1. [Summary](#1-summary)
2. [Problem Statement](#2-problem-statement)
3. [User Personas](#3-user-personas)
4. [Goals, Non-Goals & Principles](#4-goals-non-goals--principles)
5. [System Architecture & Tech Stack](#5-system-architecture--tech-stack)
6. [Core Features & MVP Scope](#6-core-features--mvp-scope)
7. [Data Model](#7-data-model)
8. [Export Payload Contract (UI ⇄ Python Exporter)](#8-export-payload-contract-ui--python-exporter)
9. [Template & Rule Versioning](#9-template--rule-versioning)
10. [Build Order & Phased Roadmap](#10-build-order--phased-roadmap)
11. [Risks, Trade-offs & Open Questions](#11-risks-trade-offs--open-questions)
12. [Appendix](#12-appendix)

---

## 1. Summary

**Teacher Dashboard PH** is an offline-first, privacy-first app that lets Philippine public school teachers:

- set up classes and student rosters,
- enter scores and mark attendance quickly (on a laptop or phone, with or without internet),
- see progress at a glance with charts, and
- produce **official DepEd Excel files** by filling the teacher's existing `.xlsx` templates (E-Class Records, attendance/school forms) with a Python + `openpyxl` exporter that preserves the template's formulas, layout, and validations.

All learner data lives **on the teacher's device**. Optional backups go to **the teacher's own Google Drive**. There is **no central app database** of student records.

It is also a **learning project** for React / Next.js, TypeScript, and Python, so the design favors clear boundaries, small testable pieces, and a deliberate build order.

---

## 2. Problem Statement

Public school teachers in the Philippines are required to submit grades and attendance using DepEd-issued Excel templates — E-Class Records (ECR) that differ by grade level/learning area/track (Kinder, Grade 1, Grades 2–10 by learning area, SHS) plus school forms for attendance (e.g., SF2-style daily attendance).

Today, teachers:

1. **Type directly into large, fragile spreadsheets.** Templates have hundreds of formula cells, protected regions, and hidden helper sheets. One wrong paste can break a formula.
2. **Work on phones or slow laptops, often offline.** Excel on mobile is cramped; connectivity in many schools is unreliable.
3. **Have no quick view of progress.** Spotting at-risk learners, missing scores, or attendance patterns means scrolling across term sheets.
4. **Repeat the same data entry** (school info, roster, LRNs) across several templates per section/subject.
5. **Risk privacy issues** when files are shared through chat apps or stored on shared computers. Learner names and LRNs are personal information under the **Data Privacy Act of 2012 (RA 10173)**.
6. **Deal with template churn.** DepEd periodically updates templates and grading rules (e.g., the move to a 3-term structure in the v26 templates), and older records must still be reproducible.

**Opportunity:** A fast, mobile-friendly entry dashboard that treats the official template as the *output format*, not the *input interface*.

---

## 3. User Personas

### Persona A — "Ma'am Liza", Grade 7 Science Teacher (primary)

- Teaches 5–6 sections, ~40–50 learners each, one learning area.
- Uses a personal Android phone daily, a shared or aging Windows laptop at school.
- Internet: mobile data, intermittent at school.
- **Needs:** fast score entry right after a quiz, attendance in under a minute, one-click ECR export at term end.
- **Pain:** re-entering rosters per template; Excel crashing on the phone.

### Persona B — "Sir Mark", SHS Teacher (primary)

- Teaches Core and Applied/Elective subjects across strands; elective subjects need **teacher-defined component weights** (supported by the SHS template's INPUT DATA sheet).
- Uses a MacBook and an iPhone.
- **Needs:** correct weight configuration per subject, clear term grades, preview before export.

### Persona C — "Teacher Joy", Kinder / Grade 1 Adviser (secondary)

- Uses checklist/competency-style records (Kinder, Grade 1 PACE / reading & literacy sheets) — structurally different from WW/PT/Exam ECRs.
- **Needs:** simple per-learner observation entry and attendance summaries.
- **Note:** Supported **after** MVP (different template shape).

### Persona D — "The School Head / Coordinator" (stakeholder, not a user)

- Receives the exported `.xlsx` files. Never uses the app.
- **Needs:** files indistinguishable from a correctly hand-filled official template — formulas intact, layout untouched.

### Persona E — "Kevin, the Builder" (developer persona)

- Solo learner. Needs an architecture that can be built incrementally, tested in isolation, and understood line by line.

---

## 4. Goals, Non-Goals & Principles

### 4.1 Goals

| # | Goal | Measure of success |
| --- | --- | --- |
| G1 | Fast data entry | Enter 45 scores for one assessment in < 2 min on a phone; mark attendance for a class in < 60 s. |
| G2 | Works fully offline | All entry, charts, and Excel export work with networking disabled (after first install). |
| G3 | Faithful template output | Exported file opens in Excel with all original formulas, sheet layout, and data validations intact; computed grades match the app's preview. |
| G4 | Privacy by design | No learner data leaves the device except to the teacher's own Google Drive, on explicit action/consent. |
| G5 | Cross-platform | Usable on desktop browsers (macOS/Windows/Linux), Android, and iOS from one codebase. |
| G6 | Reproducible history | A class record created on template `v26` still exports correctly on `v26` after `v27` ships. |
| G7 | Learning value | Each layer (UI, state, storage, exporter, sync) is understandable and testable on its own. |

### 4.2 Non-Goals (for now)

- **No central database / backend storing learner records.** No Supabase/Firebase/Postgres for grades, rosters, or attendance.
- No multi-teacher collaboration or real-time co-editing.
- No integration with DepEd LIS or other official systems.
- No admin/school-head portal or analytics across teachers.
- No authoring or redesigning of DepEd templates — the app **fills** templates, it never restyles them.
- No in-app spreadsheet editor that mimics Excel.
- No parent/learner-facing features.
- No native-store releases in MVP (PWA first; native wrappers later).

### 4.3 Privacy Principles

1. **Local is the source of truth.** All records live in on-device storage (IndexedDB; local files on desktop).
2. **No central record database.** The app's hosting serves only static code and templates. It never receives learner data.
3. **User-owned backups.** Backup/restore uses the teacher's **own Google Drive** via OAuth, with the **narrowest scopes** possible (`drive.appdata` and/or `drive.file` — never full `drive`).
4. **Explicit consent.** Sign-in and every first backup are explicit user actions; auto-backup is opt-in.
5. **Data minimization.** Store only what templates need (name, LRN, sex, scores, attendance). No birthdays, addresses, or photos unless a template requires them.
6. **No third-party analytics or trackers** that could see learner data. Crash reporting, if any, must strip payloads.
7. **Easy exit.** Teachers can export everything (JSON + `.xlsx`) and wipe local data in one action.
8. **Optional encryption (post-MVP).** Passphrase-based client-side encryption of backup files before upload.

### 4.4 Offline-First Principles

1. **Every core flow works offline:** class setup, roster, scores, attendance, charts, Excel export.
2. **Network is an enhancement:** only Google sign-in and Drive backup/restore need connectivity.
3. **App shell + templates + Python runtime are cached** on first load (Service Worker / PWA), or bundled in desktop/mobile wrappers.
4. **Writes are instant and local;** sync is a separate, background, resumable concern.
5. **Request persistent storage** (`navigator.storage.persist()`) and warn the user if the browser may evict data.

### 4.5 Engineering Principles

- **Contracts first:** the data model and export payload are versioned schemas that every layer agrees on.
- **Pure core, thin adapters:** grading logic and the exporter are pure functions (`input → output`); storage, file I/O, and network live in adapters.
- **Mapping is data, not code:** template cell coordinates live in versioned *template manifests*, not hard-coded in Python.
- **Test at the seams:** schema validation, golden-file exporter tests, and grade-parity tests (app math vs. template formulas).
- **YAGNI:** ship the smallest vertical slice, then expand.

---

## 5. System Architecture & Tech Stack

### 5.1 High-Level Architecture

```mermaid
flowchart TD
    subgraph Device["Teacher's Device (all data stays here)"]
        UI["Next.js + React UI<br/>(TypeScript, Tailwind)"]
        State["App State & Domain Logic<br/>(grading rules engine, selectors)"]
        DB[("IndexedDB<br/>via Dexie")]
        Builder["Payload Builder<br/>(TS, Zod-validated)"]
        subgraph Exporter["Excel Exporter (Python + openpyxl)"]
            Worker["Web Worker running Pyodide<br/>(browser / PWA / mobile)"]
            Native["Native CPython<br/>(desktop sidecar / dev CLI)"]
        end
        Templates[("Versioned Templates<br/>+ Manifests (.xlsx + JSON)")]
        SW["Service Worker<br/>(offline cache)"]
    end

    Drive[("Teacher's own<br/>Google Drive")]
    Host["Static Hosting<br/>(code + templates only, no data)"]

    UI <--> State
    State <--> DB
    State --> Builder
    Builder -->|"ExportPayload JSON"| Exporter
    Templates --> Exporter
    Exporter -->|".xlsx bytes + report"| UI
    DB <-->|"OAuth + Drive API<br/>backup / restore"| Drive
    Host -->|"first load / updates"| SW
    SW --> UI
```

**Key idea:** the app is a **static, client-only application**. The only server involved serves files; it has no database and no API that touches learner data.

### 5.2 Tech Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | **Next.js 16 (App Router)**, built as a **static export** | Learning goal; file-based routing; static export means no server holds data and the build can be wrapped for desktop/mobile. |
| UI | **React 19** + **TypeScript 5** | Type safety across the data model and payload. |
| Styling | **Tailwind CSS v4** | Fast, consistent, responsive UI. |
| Components | Headless primitives (e.g., Radix UI / shadcn-style) | Accessible inputs, dialogs, menus without heavy styling lock-in. |
| Local storage | **IndexedDB via Dexie.js** | Structured, indexed, transactional, large capacity; `liveQuery` gives reactive reads. |
| App state | React state + **Zustand** for UI/session state; Dexie as the persistent store | Keep persistent data in one place; avoid duplicating DB in memory. |
| Validation | **Zod** (TS) → generated **JSON Schema** → validated again in Python (`jsonschema` or `pydantic`) | One contract, enforced on both sides. |
| Charts | **Recharts** | Declarative React API, enough for bar/line/distribution charts; easy to learn. (Alternative: Chart.js via `react-chartjs-2` if bundle size becomes an issue.) |
| Excel export | **Python 3 + `openpyxl`** | Fills existing templates; preserves formulas as text. Runs in **Pyodide** (WebAssembly) in-browser, or native CPython on desktop/dev. |
| Offline | **Service Worker / PWA manifest** (e.g., Serwist or a hand-written SW) | Cache app shell, templates, Pyodide runtime. |
| Auth / Sync | **Google Identity Services** (OAuth 2.0, token model) + **Google Drive API v3** | User-owned storage; no backend required. |
| Desktop wrapper (later) | **Tauri** (preferred) or Electron | Native window, local filesystem access, optional native Python sidecar. |
| Mobile wrapper (later) | **Capacitor** (Android/iOS) or installed PWA | Reuse the same static build. |
| Testing | **Vitest** (TS units), **Playwright** (E2E), **pytest** (exporter) | Fast feedback at each layer. |
| Tooling | ESLint, Prettier, `ruff` (Python), GitHub Actions CI | Consistent quality. |

### 5.3 Where Python Runs (Desktop vs. Mobile)

`openpyxl` is a **pure-Python** library, which means it can run inside **Pyodide** (CPython compiled to WebAssembly). This gives one exporter that works everywhere the browser engine runs.

| Platform | Primary execution | Fallback / notes |
| --- | --- | --- |
| Desktop browser (macOS/Windows/Linux) | Pyodide in a Web Worker | — |
| Desktop app (Tauri, later) | Pyodide in the webview (same code) | Optional bundled native Python sidecar for speed / large files. |
| Android (PWA or Capacitor) | Pyodide in a Web Worker | Watch memory on low-end phones; lazy-load the runtime only when exporting. |
| iOS (PWA or Capacitor) | Pyodide in a Web Worker (WKWebView supports WebAssembly) | No native CPython subprocess allowed on iOS — Pyodide is the only practical Python path. |
| Developer machine / CI | Native CPython CLI (`python -m exporter fill ...`) | Same package, used for tests and golden files. |

**Exporter interface (platform-agnostic):**

```text
fill(template_bytes, manifest, payload) -> (xlsx_bytes, export_report)
```

- No file paths in the core; adapters handle reading/writing files.
- `export_report` lists warnings (row overflow, missing sheet, truncated names, unknown keys).

**Why this matters:** the same Python package is imported by the CLI, by Pyodide, and by a future desktop sidecar. Only the thin I/O adapter differs.

> **Fallback plan:** if the Phase 0 fidelity spike shows `openpyxl` drops template features that matter (see §11), switch the fill engine to a lower-level approach (direct sheet-XML patching inside the `.xlsx` zip) while keeping the **same payload contract and manifests**. This is why the contract is designed independently of the library.

### 5.4 Platform Strategy

1. **Phase 1–6:** Responsive **PWA** (installable on desktop, Android, iOS home screen). Covers all target platforms with one build.
2. **Phase 7:** Wrap the static export with **Tauri** (desktop: real files, native save dialogs, optional native Python) and **Capacitor** (Android/iOS: file sharing sheet, more durable storage).

### 5.5 Repository Layout (proposed)

```text
teacher_dashboard/
├─ docs/                  # PRD, ADRs, template audits
├─ src/
│  ├─ app/                # Next.js routes (UI only)
│  ├─ components/         # Presentational components
│  ├─ domain/             # Pure TS: types, grading rules, selectors
│  ├─ schemas/            # Zod schemas (data model + ExportPayload)
│  ├─ storage/            # Dexie DB, repositories, migrations
│  ├─ export/             # Payload builder + Pyodide worker bridge
│  └─ sync/               # Google auth + Drive backup/restore
├─ exporter/              # Python package (openpyxl fill engine)
│  ├─ exporter/           # fill(), manifest loader, validators
│  └─ tests/              # pytest + golden files
├─ templates/             # Versioned .xlsx + manifest.json per template
└─ public/                # Static assets (built copies of templates, Pyodide)
```

---

## 6. Core Features & MVP Scope

### 6.1 Feature Overview

| # | Feature | MVP? | Notes |
| --- | --- | --- | --- |
| F1 | Teacher & school profile | Yes | Region, division, school ID/name, school year, teacher name. Entered once, reused in every export. |
| F2 | Class setup | Yes | Grade level, section, learning area/subject, track/cluster, template + version, grading ruleset. |
| F3 | Student roster | Yes | Add/edit/reorder learners; LRN, name parts, sex; CSV/paste import; reuse roster across subjects of the same section. |
| F4 | Grade entry | Yes | Create assessments per term & component (WW/PT/Exam) with HPS; fast grid entry; live computed term grade. |
| F5 | Attendance tracking | Yes (basic) | Daily present/absent/tardy/excused per learner; monthly summaries. Export to an attendance form is **post-MVP** (needs template). |
| F6 | Charts & analytics | Yes (basic) | Class grade distribution, per-learner trend, missing-score list, attendance rate. |
| F7 | Excel export (ECR) | Yes | Fill the class's pinned template version; download/share `.xlsx`; show export report. |
| F8 | Local backup file | Yes | Export/import full data as JSON (works without Google). |
| F9 | Google Drive backup/restore | Later: Phase 5 | Teacher's own Drive, narrow scopes. |
| F10 | Attendance form export (SF2-style) | Later: Post-MVP | Requires adding the template + manifest. |
| F11 | Kinder / Grade 1 checklist records | Later: Post-MVP | Different template shape. |
| F12 | Client-side backup encryption | Later: Post-MVP | Passphrase-based. |
| F13 | Desktop/mobile native wrappers | Later: Phase 7 | Tauri / Capacitor. |

**MVP template target:** one ECR family first — **Grades 2–10 Core (`ecr_2to10_v26_core`)** or **SHS (`ecr_shs_v26`)** (pick in Phase 0; see Open Questions). Others follow by adding manifests.

### 6.2 Feature Requirements

#### F1 — Teacher & School Profile
- Stored once per device; editable.
- Fields map to the template's `INPUT DATA` sheet via the manifest.

#### F2 — Class Setup
- Wizard: *school year → grade level → section → learning area/subject → (SHS) category/cluster → template auto-selected*.
- Each class **pins** `templateId@version` and `rulesetId@version` at creation (see §9).
- Elective/SHS: allow teacher-defined component weights when the template supports it; validate that weights sum to 100%.

#### F3 — Student Roster
- Required: `lastName`, `firstName`, `sex`. Recommended: `lrn` (12 digits), `middleName`, `nameExtension`.
- Validation: unique LRN per class, LRN format check, warn on duplicates.
- Ordering: default DepEd convention (grouped by sex, alphabetical by surname) with manual override.
- Import: paste from spreadsheet / CSV with a preview and column mapping.
- Capacity warning when roster exceeds template rows (e.g., 50 per sex block in v26 term sheets — confirm per template).

#### F4 — Grade Entry
- Per term (Term 1–3 in v26), per component (WW, PT, Exam), create assessments with title, date, HPS.
- Respect template slot limits (v26 SHS: 10 WW slots, 10 PT slots, 3 Exam slots per term).
- Grid entry optimized for keyboard (desktop) and numeric keypad (mobile): Enter moves down, auto-save on blur.
- Validation: `0 ≤ score ≤ HPS`; blank ≠ zero (blank = not yet taken).
- Live preview of PS/WS/initial/term grade using the class's pinned ruleset.

#### F5 — Attendance
- Calendar view per month; one tap per learner cycles status.
- "Mark all present" then edit exceptions.
- School days configurable (exclude holidays/weekends).
- Monthly totals per learner (days present/absent/tardy).

#### F6 — Charts & Analytics
- Class grade distribution (histogram by descriptor bands).
- Learner trend across assessments/terms (line chart).
- "Needs attention" list: below passing threshold, many missing scores, high absences.
- Attendance rate per month (bar chart).
- All computed locally from IndexedDB; no network.

#### F7 — Excel Export
- User picks class + scope (whole year or specific terms).
- Steps: build payload → validate (Zod) → send to exporter worker → validate again (Python) → fill template → return bytes + report.
- Show report: warnings (overflow, truncated), counts filled, template version used.
- Save/download (`.xlsx`), or share sheet on mobile.
- File name convention: `ECR_<Grade>_<Section>_<Subject>_<SY>_<templateVersion>.xlsx`.

#### F8 — Local Backup
- Export: single versioned JSON file of all local data (`backupSchemaVersion`).
- Import: validate, show diff summary, then replace or merge.

#### F9 — Google Drive Backup/Restore (Phase 5)
- Sign in with Google (explicit button). Scopes: `drive.appdata` for app backups (hidden app folder) and optionally `drive.file` for user-visible exported `.xlsx` files.
- Manual "Back up now"; optional auto-backup when online + data changed.
- Keep last N snapshots; restore from a chosen snapshot.
- Conflict policy (MVP): **snapshot-based, last-write-wins with confirmation** — no field-level merging.

### 6.3 Non-Functional Requirements

| Area | Requirement |
| --- | --- |
| Performance | UI interactions < 100 ms; class grid of 50 learners × 23 slots renders smoothly on mid-range Android; export of one ECR < 10 s on mid-range phone after runtime is loaded. |
| Offline | 100% of MVP features work in airplane mode after first load. |
| Storage | Support ≥ 10 classes × 50 learners × full school year without degradation. |
| Accessibility | Keyboard navigable, visible focus, sufficient contrast, tap targets ≥ 44 px. |
| Localization | English UI first; strings externalized for Filipino later. |
| Security | No secrets in client; OAuth tokens in memory only (or short-lived storage); CSP headers; no third-party scripts with data access. |
| Reliability | All writes transactional; schema migrations tested; no data loss on app update. |

---

## 7. Data Model

### 7.1 Conventions

- IDs: client-generated **UUIDv7** (sortable, collision-safe offline).
- Every record: `id`, `createdAt`, `updatedAt`, `deletedAt?` (soft delete for safe sync/restore).
- Dates as ISO strings (`YYYY-MM-DD`); timestamps as ISO 8601 UTC.
- Scores stored **raw**; all derived values (PS, WS, grades) are **computed**, never stored as truth.

### 7.2 Entity Relationship Diagram

```mermaid
erDiagram
    TEACHER_PROFILE ||--o{ CLASS : teaches
    SCHOOL_YEAR ||--o{ CLASS : contains
    SECTION ||--o{ CLASS : "has subjects"
    SECTION ||--o{ LEARNER : "roster of"
    CLASS ||--o{ ENROLLMENT : includes
    LEARNER ||--o{ ENROLLMENT : "enrolled in"
    CLASS ||--o{ ASSESSMENT : has
    ASSESSMENT ||--o{ SCORE : records
    ENROLLMENT ||--o{ SCORE : earns
    SECTION ||--o{ ATTENDANCE_RECORD : tracks
    LEARNER ||--o{ ATTENDANCE_RECORD : "marked for"
    CLASS }o--|| TEMPLATE_VERSION : "pinned to"
    CLASS }o--|| RULESET_VERSION : "graded by"
    CLASS ||--o{ EXPORT_LOG : produces
```

### 7.3 Entities

| Entity | Key fields | Notes |
| --- | --- | --- |
| `TeacherProfile` | name, region, division, district, schoolId, schoolName | One per device (multi-profile later). |
| `SchoolYear` | label (`2026-2027`), startDate, endDate, termCount | Terms derived from ruleset. |
| `Section` | schoolYearId, gradeLevel, name, adviser? | A homeroom group; owns the roster and attendance. |
| `Learner` | sectionId, lrn?, lastName, firstName, middleName?, nameExt?, sex (`M`/`F`), order | Reused across all subjects of the section. |
| `Class` | sectionId, schoolYearId, subject, learningArea, category?, cluster?, templateRef, rulesetRef, customWeights? | One subject taught to one section = one ECR file. |
| `Enrollment` | classId, learnerId, status (`active`/`dropped`/`transferred`), dateFrom/To | Handles mid-year moves without deleting history. |
| `Assessment` | classId, term (`T1`/`T2`/`T3`), component (`WW`/`PT`/`EX`), slot (1..N), title, date, hps, subKind? | `slot` maps directly to a template column; `subKind` for SHS exam sub-parts (summative 1/2, term exam). |
| `Score` | assessmentId, enrollmentId, value (number \| null), note? | `null` = not taken; `0` = scored zero. |
| `AttendanceRecord` | sectionId, learnerId, date, status (`P`/`A`/`T`/`E`) | Section-level (not per subject) — matches school forms. |
| `SchoolCalendar` | schoolYearId, date, isSchoolDay, label? | Holidays/suspensions. |
| `TemplateVersion` | templateId, version, file hash, manifest | Shipped with the app (read-only). |
| `RulesetVersion` | rulesetId, version, weights, transmutation, rounding, passing | Shipped with the app (read-only). |
| `ExportLog` | classId, templateRef, payloadHash, createdAt, warnings | Audit trail; no file stored. |
| `SyncState` | lastBackupAt, lastBackupId, driveFileIds | Local only. |

### 7.4 Local Storage Layout (Dexie / IndexedDB)

- One database: `teacher_dashboard`, versioned with explicit Dexie migrations.
- Object stores mirror entities; indexes on foreign keys (`classId`, `sectionId`, `[assessmentId+enrollmentId]`, `[sectionId+date]`).
- **Repository layer** (`src/storage/*Repo.ts`) is the only code that touches Dexie — UI never queries the DB directly.

---

## 8. Export Payload Contract (UI ⇄ Python Exporter)

### 8.1 Design Rules

1. **Semantic, not positional.** The payload says *"Term 1, WW slot 3, learner X scored 18"* — it never contains cell addresses. Cell addresses live in the **template manifest**.
2. **Self-describing & versioned.** `payloadSchemaVersion`, `template`, and `ruleset` refs are mandatory.
3. **Raw inputs only.** The payload carries what a teacher would type into the template; the template's formulas compute the rest.
4. **No I/O in the contract.** No `template_path` / `output_path`. Adapters supply bytes and receive bytes.
5. **Validated twice.** Zod before sending; JSON Schema/pydantic in Python before filling.
6. **Deterministic.** Same payload + same template version → byte-equivalent cell values (enables golden tests).

### 8.2 Payload Shape (v1, illustrative)

```json
{
  "payloadSchemaVersion": "1.0.0",
  "kind": "ecr",
  "template": { "id": "ecr_shs", "version": "v26" },
  "ruleset":  { "id": "deped_shs_2026", "version": "1.0.0" },
  "generatedAt": "2026-11-29T16:00:00Z",

  "meta": {
    "region": "Region V",
    "division": "Iriga City",
    "schoolId": "12345",
    "schoolName": "Zeferino Arroyo High School",
    "schoolYear": "2026-2027",
    "teacher": "Cruzata, Kevin Alejandro",
    "gradeLevel": 11,
    "section": "Diamond",
    "subjectCategory": "SSHS - CORE",
    "cluster": "CORE",
    "subject": "General Science"
  },

  "config": {
    "customWeights": null,
    "termsTaught": 3,
    "unitsPerTerm": 2
  },

  "learners": [
    { "key": "L1", "lrn": "123456789012", "lastName": "Alvarez y de la Rosa",
      "firstName": "Juan Miguel", "middleName": null, "nameExt": null, "sex": "M" },
    { "key": "L2", "lrn": "223456789012", "lastName": "Santos-Ocampo",
      "firstName": "Maria Angelica Victoria", "middleName": null, "nameExt": null, "sex": "F" }
  ],

  "terms": [
    {
      "term": "T1",
      "components": {
        "WW": {
          "hps": [20, 25, null],
          "scores": { "L1": [18, 20, null], "L2": [19, 24, null] }
        },
        "PT": {
          "hps": [50],
          "scores": { "L1": [45], "L2": [49] }
        },
        "EX": {
          "hps": [30, 30, 100],
          "scores": { "L1": [25, 27, 90], "L2": [29, 28, 98] }
        }
      }
    }
  ]
}
```

**Notes**

- Arrays are **slot-indexed** (index 0 = slot 1). `null` = leave cell empty.
- `learners[].key` is a payload-local reference (not the DB UUID and not the LRN) so LRN-less learners still work and internal IDs never leak into files.
- Learner **order in the array is the output order** within each sex block; the exporter groups by `sex` using manifest rules.
- Name formatting (e.g., `LAST, FIRST MIDDLE EXT.`) is a manifest-level rule, so different templates can format names differently.
- Attendance export uses a separate `kind: "attendance"` payload (post-MVP) with the same envelope.

### 8.3 Template Manifest (per template version)

A JSON file that tells the exporter **where** each semantic field goes. Example (abridged, values from the current v26 SHS template):

```json
{
  "templateId": "ecr_shs",
  "version": "v26",
  "fileSha256": "…",
  "sheets": {
    "input": "INPUT DATA",
    "terms": { "T1": "Term 1", "T2": "Term 2", "T3": "Term 3" }
  },
  "meta": {
    "region": "INPUT DATA!F10", "division": "INPUT DATA!F11",
    "schoolId": "INPUT DATA!F13", "schoolName": "INPUT DATA!F14",
    "schoolYear": "INPUT DATA!F16", "teacher": "INPUT DATA!F22",
    "gradeLevel": "INPUT DATA!F24", "section": "INPUT DATA!F25",
    "subjectCategory": "INPUT DATA!F28", "cluster": "INPUT DATA!F29",
    "subject": "INPUT DATA!F30"
  },
  "roster": {
    "male":   { "sheet": "INPUT DATA", "startRow": 11, "maxRows": 50, "cols": { "lrn": "N", "name": "O" } },
    "female": { "sheet": "INPUT DATA", "startRow": 11, "maxRows": 50, "cols": { "lrn": "R", "name": "S" } },
    "nameFormat": "{lastName}, {firstName} {middleName} {nameExt}"
  },
  "termGrid": {
    "hpsRow": 14,
    "maleStartRow": 17,
    "femaleStartRow": 68,
    "components": {
      "WW": { "startCol": "D",  "slots": 10 },
      "PT": { "startCol": "Q",  "slots": 10 },
      "EX": { "startCol": "AD", "slots": 3 }
    }
  },
  "writableRanges": ["INPUT DATA!F10:F52", "INPUT DATA!N11:S60", "Term *!D14:AF116"],
  "protectedCells": "never write to any cell containing a formula"
}
```

> Row counts/limits above must be verified per template during Phase 0 and are recorded in a template audit (`docs/templates/<id>-<version>.md`).

### 8.4 Exporter Guarantees

- **Never overwrites a formula cell.** Before writing, check the target cell; if it holds a formula, abort with an error (manifest bug).
- **Only writes inside `writableRanges`.**
- Sets `fullCalcOnLoad` so Excel recomputes on open.
- Returns an `export_report`: `{ filledCells, warnings[], errors[], templateRef, payloadHash }`.
- Overflow (more learners/slots than template rows/columns) → hard error with a clear message, never silent truncation.

---

## 9. Template & Rule Versioning

### 9.1 Concepts

| Concept | Example | Changes when… |
| --- | --- | --- |
| **Template version** | `ecr_shs@v26` | DepEd releases a new `.xlsx` layout. |
| **Manifest version** | bundled with the template version | Cell map is corrected for the same template. |
| **Ruleset version** | `deped_shs_2026@1.0.0` | Weights, transmutation table, rounding, or passing rules change. |
| **Payload schema version** | `1.0.0` (semver) | The contract between UI and exporter changes. |
| **Local DB schema version** | Dexie version `n` | The on-device data structure changes. |

### 9.2 Rules

1. **Pin on create.** A `Class` stores `templateRef` and `rulesetRef` when created. Updates to the app never silently change them.
2. **Ship, never delete.** Old template files, manifests, and rulesets remain bundled so old classes still export identically.
3. **Explicit upgrade.** A teacher may *opt in* to move a class to a newer template/ruleset; the app shows a diff of what changes (e.g., weights) and keeps an `ExportLog` of both.
4. **Templates are immutable.** Each template file is identified by its SHA-256; the manifest refuses to run against a mismatched file.
5. **Ruleset parity.** The TypeScript grading engine (used for live previews and charts) must match the template formulas. Parity tests compare app-computed grades to template-computed grades for sample payloads.
6. **Semver for the payload.** Minor = additive optional fields; major = breaking. Exporter supports the current major and rejects others with a clear message.

```mermaid
flowchart LR
    A["New DepEd template released"] --> B["Add template file + new manifest (new version)"]
    B --> C["Template audit doc + golden tests"]
    C --> D["Add/confirm ruleset version + parity tests"]
    D --> E["Ship app update"]
    E --> F["New classes default to new version"]
    E --> G["Existing classes stay pinned (opt-in upgrade)"]
```

---

## 10. Build Order & Phased Roadmap

### 10.1 Why Contracts and the Python Pipeline Come First

The **official `.xlsx` file is the product's final deliverable**. If the exporter can't faithfully fill the template, nothing else matters. And the data model is the foundation every screen sits on.

- **Biggest technical risk first.** Whether `openpyxl` preserves the DepEd templates (formulas, validations, conditional formatting) is the main unknown. Discovering a problem after building the UI would force a redesign.
- **The template defines the data.** Slot limits (10 WW, 10 PT, 3 Exam per term), roster capacity, and name formats come from the template. Modeling these first prevents UI that allows data the template can't hold.
- **Stable contracts enable parallel learning.** Once `ExportPayload` is locked, the UI can be built and tested against sample payloads, and the exporter against golden files — independently.
- **Fast, testable feedback loop.** A Python CLI + pytest is the quickest way to iterate on templates without any UI.
- **Learning order.** Data modeling → Python → TypeScript types → React UI is a natural progression from simple to complex.

### 10.2 Roadmap

```mermaid
flowchart LR
    P0["Phase 0<br/>Template audit & spike"] --> P1["Phase 1<br/>Data model + payload + Python exporter"]
    P1 --> P2["Phase 2<br/>Exporter in browser (Pyodide)"]
    P2 --> P3["Phase 3<br/>Local storage + core UI"]
    P3 --> P4["Phase 4<br/>Charts & analytics"]
    P4 --> P5["Phase 5<br/>Google Drive backup"]
    P5 --> P6["Phase 6<br/>PWA/offline polish"]
    P6 --> P7["Phase 7<br/>Desktop & mobile wrappers"]
```

| Phase | Goal | Key deliverables | Exit criteria | You learn |
| --- | --- | --- | --- | --- |
| **0 — Template audit & fidelity spike** | Know exactly what each template needs and whether `openpyxl` preserves it. | Template audit docs (sheets, writable ranges, slot limits, roster capacity, validations, conditional formatting); round-trip test: load → save → diff; decision record (ADR-001) on fill engine. | Signed-off ADR: `openpyxl` OK *or* XML-patch fallback chosen. MVP template chosen. | `.xlsx` internals (zip + XML), openpyxl basics. |
| **1 — Data model, payload schema, Python exporter** | Lock the contracts and produce correct files from JSON. | `docs/data-model.md`; Zod schemas + generated JSON Schema; manifest format; Python `exporter` package with `fill()`; CLI; pytest golden-file tests; refactor `scripts/update_ecr.py` into the package. | `python -m exporter fill sample.json` produces a file that opens in Excel with intact formulas and expected grades; tests green in CI. | Schema design, Python packaging, testing, TS types. |
| **2 — Exporter in the browser** | Run the same Python code client-side. | Pyodide Web Worker; TS bridge (`exportEcr(payload) → Blob`); minimal page: paste JSON → download `.xlsx`; static export build verified. | Export works offline in desktop Chrome/Safari and on a real Android + iPhone. | Web Workers, WebAssembly, Next.js static export. |
| **3 — Local storage + core UI** | Real teacher workflows. | Dexie DB + repositories + migrations; profile, class setup wizard, roster (with import), grade grid, attendance; payload builder from DB; live grade preview (TS rules engine + parity tests). | A teacher can set up a class, enter a term of scores and attendance offline, and export a correct ECR. | React 19 patterns, forms, state, IndexedDB. |
| **4 — Charts & analytics** | Insight at a glance. | Recharts dashboards: distribution, trends, missing scores, attendance rate; "needs attention" list. | Charts update live from local data; render smoothly with 50 learners. | Data visualization, derived state/selectors. |
| **5 — Google Drive backup/restore** | User-owned backup. | Google sign-in (GIS), `drive.appdata` snapshots, restore UI, retention policy, optional save-exports-to-Drive (`drive.file`). | Backup on device A → restore on device B with identical data. OAuth consent screen configured. | OAuth 2.0, REST APIs, sync trade-offs. |
| **6 — PWA & offline polish** | Installable, durable, fast. | Service worker caching (shell, templates, Pyodide), install prompts, persistent-storage request, update flow, accessibility pass, performance budget. | Lighthouse PWA checks pass; full flow in airplane mode on Android & iOS. | Service workers, caching strategies, a11y. |
| **7 — Desktop & mobile wrappers** | Native feel where it helps. | Tauri desktop build (native save dialogs, local files, optional Python sidecar); Capacitor Android/iOS (share sheet, durable storage). | Installable builds on macOS/Windows/Linux, Android, iOS (test devices). | Tauri/Capacitor, platform constraints. |
| **Post-MVP** | Breadth. | More ECR families via manifests, attendance form export, Kinder/Grade 1 records, backup encryption, Filipino UI. | — | — |

### 10.3 Current Repo State → Alignment Tasks

The repo already contains useful groundwork; a few items conflict with this PRD:

| Item | Status | Action |
| --- | --- | --- |
| `public/templates/*.xlsx` (v26: Kinder, Grade 1, 2–10 Core/MAPEH/GMRC-EP/EPP-TLE, SHS) | Useful | Move to `templates/<id>/<version>/`, add SHA-256 + manifests (Phase 0–1). |
| `scripts/update_ecr.py` | Good prototype | Becomes the seed of the `exporter` package. Currently hard-codes cells, writes only slot 1 of each component, and mixes file I/O with logic — address in Phase 1. |
| `@supabase/supabase-js` dependency | Conflicts with "no central DB" | Remove in Phase 1. Update the `prof-g` skill's stack list accordingly. |
| `exceljs`, `xlsx-populate` dependencies | Undecided | Keep only if Phase 0 chooses a JS fallback; otherwise remove. |
| `next.config.ts` (`cacheComponents`, `partialPrefetching`) | Needs verification | Confirm compatibility with static export against the bundled Next 16 docs (`node_modules/next/dist/docs/`) in Phase 2. |

---

## 11. Risks, Trade-offs & Open Questions

### 11.1 Risks

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R1 | **`openpyxl` drops template features.** Loading the v26 templates already emits warnings: *"Data Validation extension is not supported and will be removed"* and *"Conditional Formatting extension is not supported and will be removed."* These `x14` extensions (e.g., cross-sheet dropdowns, newer conditional formats) would be stripped on save. Images, shapes, and some styles may also be lost. | **High** (observed) | High | Phase 0 round-trip audit; diff original vs. saved XML. If losses matter → **XML-patch fill engine** (open the `.xlsx` zip, edit only the target cells' XML, leave everything else byte-identical). Keep the payload/manifest contract unchanged either way. |
| R2 | **Formulas aren't recalculated by `openpyxl`.** It writes values and keeps formulas as text, but cached results go stale. Excel recalculates on open (`fullCalcOnLoad`), but mobile previewers, Google Drive preview, and some viewers may show blanks or old values. | High | Medium | Set `fullCalcOnLoad`; tell users to open in Excel/Sheets before submitting; app shows its own computed grades; parity tests via LibreOffice headless recalculation in CI (dev only). Optional later: a Python formula engine (e.g., `formulas`/`pycel`) to write cached values — evaluate cost. |
| R3 | **Python on mobile.** iOS forbids native interpreters/subprocesses; Android native Python is heavy. | Certain | High | Pyodide (WASM) as the single cross-platform runtime. Lazy-load only when exporting; cache via service worker. |
| R4 | **Pyodide size & memory.** Runtime + `openpyxl` adds several MB to download and notable memory per export; low-end phones may struggle with large templates (e.g., Grade 1 with 17 sheets). | Medium | Medium | Load on demand in a Web Worker; preload when on Wi-Fi; measure on a low-end Android in Phase 2; fall back to XML-patch engine in TS if needed. |
| R5 | **Browser storage eviction.** Browsers may evict IndexedDB under storage pressure; Safari can clear script-writable storage for sites not used for a while unless installed to Home Screen. | Medium | **Critical** (data loss) | Request persistent storage; encourage PWA install; nudge regular backups (local JSON or Drive); show "last backup" age prominently. |
| R6 | **Template updates mid-year.** DepEd may release revised templates or rules. | Medium | Medium | Versioning & pinning (§9); opt-in upgrades with diff; keep old versions bundled. |
| R7 | **Grade calculation mismatch** between app preview and template formulas (rounding, transmutation, blanks vs. zeros). | Medium | High | Parity test suite; treat the template as the source of truth; show a "preview — official grade computed in Excel" label. |
| R8 | **Google OAuth complexity for a client-only app.** Token model gives short-lived access tokens (no refresh token in browser); app verification may be needed for public release; redirects differ in Tauri/Capacitor. | Medium | Medium | Use non-sensitive scopes (`drive.file`, `drive.appdata`); keep the app in "testing" mode for personal/pilot use; re-prompt when tokens expire; research wrapper-specific OAuth flows in Phase 7. |
| R9 | **Privacy incident** (lost phone, shared laptop). | Medium | High | Optional app lock/PIN (post-MVP), backup encryption, one-tap wipe, no plaintext exports cached beyond download. |
| R10 | **Scope creep** for a solo learner. | High | Medium | Strict MVP list; one template family first; each phase has exit criteria. |

### 11.2 Key Trade-offs

| Decision | Chosen | Alternative | Why |
| --- | --- | --- | --- |
| Data location | Device-only + user Drive | Central DB (e.g., Supabase) | Privacy, offline, zero hosting cost; costs: no cross-device live sync, backup is user's responsibility. |
| Exporter language | Python + `openpyxl` (Pyodide) | JS (`exceljs`, `xlsx-populate`) | Learning goal + mature library; costs: runtime size, feature loss risk (R1). The contract keeps a JS/XML fallback open. |
| Platform approach | PWA first, wrappers later | Native apps / React Native | One codebase, fastest path; costs: storage durability and file-system limits on mobile until wrappers. |
| Sync model | Snapshot backup/restore | Field-level CRDT sync | Simple and understandable; costs: manual conflict choice if two devices diverge. |
| Derived values | Computed, not stored | Store computed grades | Single source of truth; ruleset changes don't corrupt data. |
| Mapping | Manifest JSON per template | Hard-coded Python | New templates without code changes; testable; costs: manifest authoring effort. |

### 11.3 Open Questions

1. **MVP template:** start with **SHS** (matches the existing script) or **Grades 2–10 Core** (likely the larger user base)?
2. **Fill engine:** does the Phase 0 audit show `openpyxl` losses are acceptable, or do we need the XML-patch approach?
3. **Attendance template:** which official attendance form(s) (e.g., SF2) and which version should be supported first? The repo currently has no attendance template file.
4. **Template distribution:** may DepEd templates be bundled and redistributed in the app, or should teachers import their own copies (safer licensing; app verifies by hash)?
5. **Roster sharing across subjects:** for subject teachers (not advisers), is the section roster typically identical across their classes, or do they need per-class rosters?
6. **SHS exam sub-components:** confirm how Summative 1/2 and Term Exam map to the 3 EX slots and the custom-weight cells (`F43:F48`) for electives.
7. **Recalculated values:** is "opens correctly in Excel" sufficient, or must exported files show correct values in viewers that don't recalculate (Drive preview, mobile)?
8. **Backup encryption:** required for MVP, or acceptable post-MVP given Drive's account-level protection?
9. **Multi-teacher devices:** is a shared school laptop a common case (requiring profiles + app lock earlier)?
10. **Next.js static export:** confirm Next 16 static export works with the current `next.config.ts` options, or simplify the config.

---

## 12. Appendix

### 12.1 Glossary

| Term | Meaning |
| --- | --- |
| **DepEd** | Department of Education (Philippines). |
| **ECR** | E-Class Record — the official Excel grading workbook. |
| **LRN** | Learner Reference Number (12 digits). |
| **WW / PT / EX** | Written Works / Performance Tasks / Examinations (grade components). |
| **HPS** | Highest Possible Score for an assessment. |
| **PS / WS** | Percentage Score / Weighted Score. |
| **SF2** | School Form 2 — Daily Attendance Report of Learners. |
| **SF9** | School Form 9 — Learner's Progress Report Card. |
| **SHS** | Senior High School (Grades 11–12). |
| **Pyodide** | CPython compiled to WebAssembly; runs Python in the browser. |
| **PWA** | Progressive Web App — installable, offline-capable web app. |
| **Manifest (template)** | JSON describing where each payload field goes in a template version. |

### 12.2 Templates Currently in the Repo (v26)

| File | Sheets (observed) | Shape |
| --- | --- | --- |
| `ecr_shs_v26.xlsx` | INSTRUCTIONS, INPUT DATA, Term 1–3, FINAL GRADES, HELPER | WW/PT/EX grid |
| `ecr_2to10_v26_core.xlsx` | INPUT DATA, TERM 1–3, FINAL GRADES, HELPER | WW/PT/EX grid |
| `ecr_2to10_v26_epp_tle.xlsx` | same as Core | WW/PT/EX grid |
| `ecr_2to10_v26_gmrc_ep.xlsx` | same as Core (wider term sheets) | WW/PT/EX grid (variant) |
| `ecr_2to10_v26_mapeh.xlsx` | INPUT DATA, TERM n "M and A" / "PE and H", FINAL GRADES, HELPER | Split components |
| `ecr_grade1_v26.xlsx` | Home, INPUT DATA, SF9, term summaries, PACE, literacy/language/math/GMRC, attendance summary | Competency-based (post-MVP) |
| `ecr_kinder_v26.xlsx` | Home, INPUT DATA, Term 1–3 summary, SF9 learner list | Checklist-based (post-MVP) |

### 12.3 Definition of Done (per feature)

- Schema/types updated and validated on both sides (if contract affected).
- Unit tests (Vitest/pytest) and, for exports, a golden-file test.
- Works offline.
- No learner data sent to any network endpoint except the user's Google Drive (on explicit action).
- Docs updated (PRD/ADR/template audit as relevant).
