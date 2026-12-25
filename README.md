# Lorekeeper

> **Language / Idioma:** **English** | [Português (Brasil)](./README.pt-BR.md)

A personal, cozy, bilingual (**English** default + **Brazilian Portuguese**) web library for organizing fanfiction character sheets, Markdown documents, fictional universes, and worldbuilding notes — designed to run **100% on free tiers** (Supabase + Cloudflare Pages).

---

## Overview & Free-Tier Tech Stack

Lorekeeper runs without any paid backend, paid APIs, or subscription dependencies:

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | Fast single-page application |
| Styling & Icons | Tailwind CSS v4, Lucide React, Fontsource | Cozy literary UI, light & dark themes, full EN/PT-BR glyphs |
| Internationalization | `i18next` + `react-i18next` | Instant bilingual switching (`en` default, `pt-BR`), typed keys, `Intl` formatting |
| Markdown Editor | CodeMirror 6 | Raw / Preview / Split View, syntax highlighting, toolbar, `Ctrl+S` / `Ctrl+F` |
| Safe Rendering | `markdown-it` + `DOMPurify` | Full Markdown + safe inline HTML (`<u>`, `<mark>`, `<details>`, `<kbd>`, `<sup>`, `<sub>`) |
| Client-Side Backup | `JSZip` | Full library `.zip` export directly in the browser |
| Database, Auth & Storage | Supabase (Free Tier) | PostgreSQL with RLS, username-only Auth, Edge Function recovery, private Storage |
| Hosting | Cloudflare Pages (Free Tier) | Static global hosting with automatic GitHub deploys |

---

## Implemented Features

- **Username-only authentication:** Sign up and sign in with username + password only (no email or phone required), with a one-time high-entropy recovery code verified by a rate-limited Supabase Edge Function.
- **Bilingual UI (`en` default + `pt-BR`):** Instant language switching without losing unsaved edits, persisted in `localStorage` and synced to `profiles.language`.
- **Dashboard & Library:** Greeting by time of day, counts, continue editing, recent documents & characters, favorites, nested folders, custom colored tags, and trash with restore.
- **Markdown & Inline HTML Editor:** CodeMirror 6 with Raw, Preview, and Split View modes, formatting toolbar, autosave (~1s debounce) + local offline draft protection, version history with restore, `.md` import (picker + drag-and-drop), `.md` export, and print-styled PDF export.
- **Character Sheets:** Dedicated `/characters` area with grid/list views, accent-insensitive search, folder/tag/universe/favorite filters, localized sorting (`Intl.Collator`), 20 optional fields, custom fields, freeform Markdown notes, editorial reading view, and private reference image upload via Signed URLs.
- **Full Library ZIP Backup:** Client-side `.zip` export containing all `.md` documents organized by folder, character sheets in JSON and Markdown, language-independent `metadata.json`, and a localized `README.md`.

---

## Local Development

### Prerequisites

- Node.js 20+ (LTS recommended) and `npm`
- Git
- A free [Supabase](https://supabase.com) account

### 1. Clone and install

```bash
git clone https://github.com/YOUR_USERNAME/lorekeeper-app.git
cd lorekeeper-app
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in your Supabase project URL and publishable (anon) key:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

> **Security:** Never place your Supabase `service_role` key in `.env` or any `VITE_` variable. `.env` is ignored by Git.

### 3. Run and verify locally

```bash
# Start development server
npm run dev

# Type-check with TypeScript
npm run typecheck

# Verify all i18n translation keys across locales
npm run i18n:check

# Build production bundle (outputs to dist/)
npm run build

# Preview production build locally
npm run preview
```

---

## Supabase Free-Tier Setup (Step by Step)

1. **Create a free project** in the [Supabase Dashboard](https://supabase.com/dashboard).
2. **Disable email confirmation** (required because Lorekeeper uses username-only auth with synthetic `.invalid` internal identifiers and never collects real emails):
   - Go to **Authentication → Providers → Email**.
   - Turn **OFF** **Confirm email**.
   - Click **Save**.
3. **Run all SQL migrations in order** via **SQL Editor → New query**:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_storage_policies.sql`
   - `supabase/migrations/0003_fix_profiles_and_auth.sql`
   - `supabase/migrations/0004_fix_service_role_grants.sql`
4. **Verify Row Level Security (RLS) and Private Storage**:
   - In **Table Editor**, confirm RLS is enabled on `profiles`, `folders`, `documents`, `characters`, `tags`, `document_tags`, `character_tags`, `document_versions`, `user_recovery_codes`, and `auth_rate_limits`.
   - In **Storage → Buckets**, confirm `lorekeeper-media` exists with **Public = OFF** (private). Character images are always accessed via authenticated Signed URLs and stored under `<auth.uid()>/...`.
5. **Deploy the Account Recovery Edge Function** (using the [Supabase CLI](https://supabase.com/docs/guides/cli)):
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy recover-account --no-verify-jwt
   ```
   > The `--no-verify-jwt` flag is required because users calling recovery are signed out and do not have a session JWT. The function verifies the username + recovery code hash server-side with rate limiting and rotates the recovery code on success.
6. **Copy your public API keys**:
   - Go to **Project Settings → API** and copy the **Project URL** (`VITE_SUPABASE_URL`) and **Publishable / anon key** (`VITE_SUPABASE_PUBLISHABLE_KEY`).

---

## Internationalization (i18n) & Adding a New Language

English (`en`) is always the default language on first visit (the app does not auto-detect the browser language). Translations live in `src/i18n/locales/<locale>/` organized by namespace (`common`, `auth`, `dashboard`, `documents`, `characters`, `editor`, `export`, `settings`, `errors`).

To add a new language (for example, Spanish `es`):

1. Copy `src/i18n/locales/en/` to `src/i18n/locales/es/` and translate every JSON file.
2. Add the new language entry (with its endonym, e.g., `"Español"`) to `SUPPORTED_LANGUAGES` in `src/i18n/languages.ts`.
3. Import and register the new locale resources in `src/i18n/index.ts`.
4. Add a new idempotent SQL migration in `supabase/migrations/` updating the `profiles_language_supported` `CHECK` constraint (and `handle_new_user()`) to allow the new locale code.
5. Run the verification script to confirm there are no missing, extra, or empty keys:
   ```bash
   npm run i18n:check
   ```

---

## Deploying for Free on Cloudflare Pages

1. Push your repository to GitHub (production branch: `main`).
2. In the [Cloudflare Dashboard](https://dash.cloudflare.com/), go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Select your GitHub repository and configure the build settings:
   - **Production branch:** `main`
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Add the required **Environment variables** (for both Production and Preview if desired):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
5. **SPA Routing (`_redirects`):**
   - `public/_redirects` is already included in the repository with:
     ```text
     /* /index.html 200
     ```
   - Vite copies `public/_redirects` into `dist/_redirects` during `npm run build`, ensuring that refreshing direct routes such as `/documents/:id` or `/characters/:id` never returns a 404 error.
6. Click **Save and Deploy**. Every future push to `main` automatically deploys your updated Lorekeeper instance.

---

## Security & Privacy Summary

- All user data is isolated per account via PostgreSQL **Row Level Security (`auth.uid()`)**.
- Passwords are stored and verified exclusively by Supabase Auth.
- Recovery codes are displayed once and stored only as salted SHA-256 hashes in a restricted table inaccessible to client roles.
- Rendered Markdown/HTML is sanitized with `DOMPurify` on display while preserving raw Markdown in PostgreSQL.
- Character images live in a **private** Supabase Storage bucket and are served strictly through short-lived Signed URLs.
