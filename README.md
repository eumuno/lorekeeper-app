# Lorekeeper

<p align="center">
  A personal library for fictional characters, fanfiction universes, worldbuilding and Markdown documents.
</p>

<p align="center">
  <strong>Write, organize, edit and preserve your fictional worlds.</strong>
</p>

---

## About

Lorekeeper is a personal web application designed to help writers organize their fictional universes, character profiles, creative notes and Markdown documents in one place.

The project aims to combine the flexibility of Markdown editors with the organizational features of a personal knowledge management system.

Instead of relying on multiple applications to store character sheets, worldbuilding notes, timelines and reference documents, Lorekeeper provides a centralized and customizable workspace.

**This project is currently under development.**

## Features

The following features are planned:

- [ ] User registration and authentication using username and password.
- [ ] Personal library with cloud-based data persistence.
- [ ] Character profile management.
- [ ] Customizable character sheets.
- [ ] Markdown document creation and editing.
- [ ] Raw Markdown editor.
- [ ] Formatted document preview.
- [ ] Split-view Markdown editing.
- [ ] HTML support within Markdown documents.
- [ ] Import `.md` and `.markdown` files.
- [ ] Export documents as `.md` and PDF.
- [ ] Folder organization and nested directories.
- [ ] Custom tags and favorites.
- [ ] Global document search.
- [ ] Automatic saving.
- [ ] Document version history.
- [ ] Character relationship management.
- [ ] Backup and restoration tools.
- [ ] Light and dark themes.
- [ ] Responsive interface.

## Tech Stack

The planned technology stack includes:

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| Tailwind CSS | Styling |
| Supabase | Database, authentication and storage |
| PostgreSQL | Relational database |
| CodeMirror 6 | Markdown editing |
| markdown-it | Markdown rendering |
| DOMPurify | HTML sanitization |
| Lucide | Icons |
| Cloudflare Pages | Hosting and deployment |

## Markdown Support

One of Lorekeeper's main features is its Markdown editor.

Documents should be editable in their original Markdown syntax and viewable as formatted content, with support for common Markdown elements and compatible inline HTML.

Examples include:

- Headings and text formatting.
- Lists and task lists.
- Tables and blockquotes.
- Code blocks and inline code.
- Links and images.
- HTML elements such as `<u>`, `<mark>`, `<details>` and `<summary>`.

The original Markdown source should always be preserved, allowing documents to be exported and edited in other compatible applications.

## Project Structure

The intended project structure is:

```text
lorekeeper-app/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   ├── contexts/
│   ├── hooks/
│   ├── lib/
│   ├── pages/
│   ├── services/
│   ├── styles/
│   ├── types/
│   └── utils/
├── supabase/
│   └── migrations/
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

The structure may evolve as the application grows.

## Getting Started

### Prerequisites

- Node.js (LTS recommended).
- npm.
- A Supabase account.
- Git.

### Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/lorekeeper-app.git
```

Navigate to the project directory:

```bash
cd lorekeeper-app
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a local `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

Configure the required Supabase variables:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

Never expose administrative credentials or the Supabase `service_role` key in frontend environment variables.

### Run Locally

Start the development server:

```bash
npm run dev
```

Build the application:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Deployment

The application is intended to be deployed using **Cloudflare Pages**, with Supabase providing the database, authentication and optional file storage.

The deployment should use the `main` branch as its production branch.

All required environment variables must be configured through the Cloudflare dashboard.

The project aims to remain within the free tiers of its infrastructure providers.

## Security and Privacy

Lorekeeper is designed as a personal and private workspace.

- User data must be isolated using Supabase Row Level Security (RLS).
- Authentication must never expose administrative credentials.
- Passwords must be handled exclusively by the authentication provider.
- Rendered HTML must be sanitized before display.
- Private files must not be publicly accessible.
- Users should be able to export their documents and create independent backups.

## License

No license has been assigned yet.

## Project Status

**Work in Progress.**

Lorekeeper is an independent personal project focused on creative writing, organization and software development.

