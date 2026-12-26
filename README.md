<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/brand/lorekeeper-header.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./public/brand/lorekeeper-header.svg" />
  <img alt="Lorekeeper" src="./public/brand/lorekeeper-header.svg" />
</picture>

**A quiet, private editorial workspace for worldbuilding, creative writing, and character management.**

[English](./README.md) | [Português (Brasil)](./README.pt-BR.md)

<p>
  <img src="https://img.shields.io/badge/React-19-171717?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-171717?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-171717?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-171717?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_RLS-171717?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Cloudflare_Pages-Ready-171717?style=flat-square&logo=cloudflarepages&logoColor=white" alt="Cloudflare Pages" />
  <img src="https://img.shields.io/badge/i18n-EN_%7C_PT--BR-171717?style=flat-square" alt="Bilingual EN and PT-BR" />
  <a href="https://github.com/eumuno/lorekeeper-app/actions/workflows/ci.yml"><img src="https://github.com/eumuno/lorekeeper-app/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

[Overview](#overview) · [Features](#features) · [Screenshots](#screenshots) · [Tech Stack](#architecture--tech-stack) · [Local Setup](#local-setup) · [Supabase](#supabase-configuration) · [i18n](#internationalization) · [Deploy](#deployment-on-cloudflare-pages) · [License](#license) · [Author](#author--contact)

</div>

---

## Overview

Lorekeeper is a full-stack web application designed for writers, tabletop RPG game masters, and worldbuilders who want a calm, monochrome literary environment to organize manuscripts, lore notes, and character sheets without distractions, ads, or email tracking.

Accounts are authenticated strictly by **username and password** with a cryptographically hashed **one-time recovery code**. Every database record and uploaded image is strictly isolated per user through PostgreSQL Row Level Security (RLS) and a private Supabase Storage bucket served via short-lived Signed URLs.

---

## Features

- **Privacy-First Authentication**
  - Username-only sign up and sign in (no email or phone number collected).
  - One-time high-entropy recovery code stored only as a PBKDF2 hash, rotatable through a rate-limited Supabase Edge Function (`recover-account`).
  - Optional device session persistence and password change with re-authentication.
- **Editorial Monochrome Interface & Accessibility**
  - Dark Mode by default with instant Light Mode toggle persisted in `localStorage`.
  - Built-in **High Contrast Mode** (`data-contrast="high"`) and four global **Text Size** scales (`Small`, `Default`, `Large`, `Extra large`).
  - Custom profile avatar stored privately in Supabase Storage.
- **Markdown + Safe HTML Editor**
  - Powered by CodeMirror 6 with formatting toolbar, keyboard shortcuts, find/replace, word count, and live sanitized preview (`markdown-it` + `DOMPurify`).
  - Responsive editing modes: `Raw`, `Preview`, and `Split` on desktop; `Raw` and `Preview` on mobile.
  - Debounced autosave, local draft crash recovery, automatic/manual version history snapshots, Markdown `.md` import/export, and clean PDF print stylesheet.
- **Library Organization**
  - Unlimited nested folders, custom colored tags, favorites, soft-delete trash with restore/permanent delete, and global search.
- **Character Sheets & Relationships**
  - Structured profiles (identity, universe, physical traits, personality, backstory, abilities, custom fields, and private reference images).
  - Character-to-character relationships and document backlinks.
- **Full Library Backup**
  - Client-side ZIP export containing all `.md` documents organized by folder, character sheets in JSON and Markdown, and a language-independent `metadata.json`.
- **Native Bilingual Support**
  - Instant switching between English (`en`, default) and Brazilian Portuguese (`pt-BR`) with zero page reload, synced to the user profile and verified by an automated parity script.

---

## Screenshots

| Dashboard (Dark Mode) | Dashboard (Light Mode) |
| --- | --- |
| ![Dashboard Dark Mode](./docs/screenshots/dashboard-dark.png) | ![Dashboard Light Mode](./docs/screenshots/dashboard-light.png) |

| Markdown Split Editor | Character Sheet |
| --- | --- |
| ![Markdown Split Editor](./docs/screenshots/editor-split.png) | ![Character Sheet](./docs/screenshots/character-sheet.png) |

---

## Architecture & Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite 6 | Component architecture and fast static bundle |
| Styling | Tailwind CSS v4, Fontsource (`Inter`, `Newsreader`, `JetBrains Mono`) | Editorial monochrome design tokens and self-hosted typography |
| Editor | CodeMirror 6, `markdown-it`, `DOMPurify` | Markdown + sanitized inline HTML editing and live preview |
| Backend | Supabase (Auth, PostgreSQL, Storage, Edge Functions) | Authentication, RLS-isolated data, private media, and account recovery |
| Export | JSZip, CSS `@media print` | Full `.zip` library backup and clean PDF printing |
| i18n | `i18next`, `react-i18next` | Bilingual (`en` / `pt-BR`) UI and `Intl` formatting |
| Hosting | Cloudflare Pages | Static SPA hosting with `_redirects` fallback |

---

## Local Setup

### Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- A Supabase project

### Installation

```bash
git clone https://github.com/eumuno/lorekeeper.git
cd lorekeeper
npm install
```

Create a `.env` file in the project root based on `.env.example`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_public_key_here
```

Start the development server:

```bash
npm run dev
```

### Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Runs TypeScript project build (`tsc -b`) and creates the production bundle |
| `npm run typecheck` | Runs strict TypeScript type checking without emitting files |
| `npm run preview` | Serves the production build locally for verification |
| `npm run i18n:check` | Verifies translation key parity and non-empty strings across all locales |

---

## Supabase Configuration

### Environment Variables

| Variable | Scope | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (`.env`) | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (`.env`) | Public anon/publishable key (never use `service_role` in the frontend) |

### Database & Storage Migrations

Run the SQL migrations in `supabase/migrations/` in numerical order inside the Supabase SQL Editor (or via the Supabase CLI):

1. `0001_initial_schema.sql` — Tables (`profiles`, `folders`, `tags`, `documents`, `document_tags`, `document_versions`, `characters`, `character_relations`, `document_characters`), triggers, and Row Level Security policies.
2. `0002_storage_policies.sql` — Private `lorekeeper-media` bucket (5 MB limit, image MIME allowlist) with per-user folder policies.
3. `0003_fix_profiles_and_auth.sql` — Hardened profile trigger and username availability RPC.
4. `0004_fix_service_role_grants.sql` — Explicit permissions for the `recover-account` Edge Function.

### Deploying the Recovery Edge Function

```bash
supabase login
supabase link --project-ref your-project-ref
supabase functions deploy recover-account --no-verify-jwt
```

---

## Internationalization

Lorekeeper defaults to **English (`en`)** on first visit and supports **Brazilian Portuguese (`pt-BR`)**. Translation namespaces live in `src/i18n/locales/en/` and `src/i18n/locales/pt-BR/`.

Run the parity check before committing any UI change:

```bash
npm run i18n:check
```

---

## Deployment on Cloudflare Pages

1. Connect the repository in the Cloudflare Pages dashboard.
2. Configure the build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as environment variables in Cloudflare Pages.
4. SPA client-side routing is handled automatically by `public/_redirects` (`/* /index.html 200`).

---

## License

This project is distributed under a **MIT-Based Custom License with Entity Exclusion Clause** — see the [LICENSE](./LICENSE) file for the full legal text.

---

## Author & Contact

Created and maintained by **EuMuno (@eumuno)**.

<div align="center">
  <a href="mailto:brunarosasup@gmail.com">
    <img src="https://img.shields.io/badge/Email-Contact%20me-D14836?style=for-the-badge&logo=gmail&logoColor=white" alt="Email me">
  </a>
  <a href="https://ko-fi.com/Y4P324LCFD">
    <img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi">
  </a>
</div>
