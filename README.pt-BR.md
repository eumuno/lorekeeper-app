<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/brand/lorekeeper-header.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./public/brand/lorekeeper-header.svg" />
  <img alt="Lorekeeper" src="./public/brand/lorekeeper-header.svg" />
</picture>

**Um refúgio editorial privado para worldbuilding, escrita criativa e organização de personagens.**

[English](./README.md) | [Português (Brasil)](./README.pt-BR.md)

<p>
  <img src="https://img.shields.io/badge/React-19-171717?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-171717?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-171717?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-171717?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_RLS-171717?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Cloudflare_Pages-Pronto-171717?style=flat-square&logo=cloudflarepages&logoColor=white" alt="Cloudflare Pages" />
  <img src="https://img.shields.io/badge/i18n-EN_%7C_PT--BR-171717?style=flat-square" alt="Bilíngue EN e PT-BR" />
  <a href="https://github.com/eumuno/lorekeeper-app/actions/workflows/ci.yml"><img src="https://github.com/eumuno/lorekeeper-app/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

[Visão Geral](#visão-geral) · [Funcionalidades](#funcionalidades) · [Capturas de Tela](#capturas-de-tela) · [Arquitetura e Stack](#arquitetura-e-stack) · [Instalação Local](#instalação-local) · [Supabase](#configuração-do-supabase) · [Internacionalização](#internacionalização) · [Deploy](#deploy-no-cloudflare-pages) · [Licença](#licença) · [Autoria e Contato](#autoria-e-contato)

</div>

---

## Visão Geral

O Lorekeeper é uma aplicação web full-stack criada para escritores, mestres de RPG e criadores de universos que desejam um ambiente literário monocromático, silencioso e livre de distrações para organizar manuscritos, notas de lore e fichas de personagens — sem anúncios, sem rastreamento e sem coleta de e-mail.

As contas utilizam autenticação apenas por **nome de usuário e senha**, acompanhada de um **código de recuperação de uso único** armazenado exclusivamente como hash criptográfico. Todos os registros no banco de dados e imagens enviadas ficam rigorosamente isolados por usuário via Row Level Security (RLS) no PostgreSQL e bucket privado no Supabase Storage servido por Signed URLs de curta duração.

---

## Funcionalidades

- **Autenticação Focada em Privacidade**
  - Cadastro e login apenas com nome de usuário e senha (sem coleta de e-mail ou telefone).
  - Código de recuperação de alta entropia armazenado apenas como hash PBKDF2, rotacionado por uma Supabase Edge Function com controle de taxa (`recover-account`).
  - Persistência opcional de sessão no dispositivo e troca de senha com reautenticação.
- **Interface Editorial Monocromática e Acessibilidade**
  - Modo Escuro como padrão na primeira visita, com alternância instantânea para Modo Claro salva em `localStorage`.
  - **Modo Alto Contraste** (`data-contrast="high"`) e quatro escalas globais de **Tamanho das Letras** (`Pequeno`, `Padrão`, `Grande`, `Extra grande`).
  - Avatar de perfil personalizado armazenado de forma privada no Supabase Storage.
- **Editor Markdown + HTML Seguro**
  - Construído com CodeMirror 6, barra de formatação, atalhos de teclado, localizar/substituir, contador de palavras e pré-visualização sanitizada em tempo real (`markdown-it` + `DOMPurify`).
  - Modos responsivos: `Código`, `Visualização` e `Dividido` no desktop; `Código` e `Visualização` no mobile.
  - Salvamento automático com debounce, recuperação de rascunho local, histórico de versões automático/manual, importação/exportação `.md` e folha de estilo dedicada para impressão/PDF.
- **Organização da Biblioteca**
  - Pastas aninhadas ilimitadas, tags personalizadas com cores, favoritos, lixeira com restauração/exclusão permanente e busca global.
- **Fichas de Personagens e Vínculos**
  - Perfis completos (identidade, universo, aparência, personalidade, história, habilidades, campos personalizados e imagens de referência privadas).
  - Relacionamentos entre personagens e vínculos diretos com documentos.
- **Backup Completo da Biblioteca**
  - Exportação ZIP gerada no navegador contendo todos os documentos `.md` organizados por pasta, fichas de personagens em JSON e Markdown e um arquivo `metadata.json` independente de idioma.
- **Suporte Bilíngue Nativo**
  - Alternância instantânea entre inglês (`en`, padrão) e português brasileiro (`pt-BR`) sem recarregar a página, sincronizada com o perfil do usuário e validada por script automatizado.

---

## Capturas de Tela

| Painel (Modo Escuro) | Painel (Modo Claro) |
| --- | --- |
| ![Painel Modo Escuro](./docs/screenshots/dashboard-dark.png) | ![Painel Modo Claro](./docs/screenshots/dashboard-light.png) |

| Editor Markdown Dividido | Ficha de Personagem |
| --- | --- |
| ![Editor Markdown Dividido](./docs/screenshots/editor-split.png) | ![Ficha de Personagem](./docs/screenshots/character-sheet.png) |

---

## Arquitetura e Stack

| Camada | Tecnologia | Função |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite 6 | Arquitetura de componentes e bundle estático rápido |
| Estilização | Tailwind CSS v4, Fontsource (`Inter`, `Newsreader`, `JetBrains Mono`) | Tokens editoriais monocromáticos e tipografia auto-hospedada |
| Editor | CodeMirror 6, `markdown-it`, `DOMPurify` | Edição de Markdown + HTML inline sanitizado e preview em tempo real |
| Backend | Supabase (Auth, PostgreSQL, Storage, Edge Functions) | Autenticação, isolamento via RLS, mídia privada e recuperação de conta |
| Exportação | JSZip, CSS `@media print` | Backup completo em `.zip` e impressão limpa em PDF |
| i18n | `i18next`, `react-i18next` | Interface bilíngue (`en` / `pt-BR`) e formatação via `Intl` |
| Hospedagem | Cloudflare Pages | Hospedagem estática SPA com fallback em `_redirects` |

---

## Instalação Local

### Pré-requisitos

- Node.js 20 ou superior
- npm 10 ou superior
- Um projeto configurado no Supabase

### Passo a passo

```bash
git clone https://github.com/eumuno/lorekeeper.git
cd lorekeeper
npm install
```

Crie um arquivo `.env` na raiz do projeto com base no `.env.example`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sua_chave_publica_aqui
```

Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

### Scripts Disponíveis

| Script | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Executa o build TypeScript (`tsc -b`) e gera o pacote de produção |
| `npm run typecheck` | Executa a checagem estrita de tipos sem emitir arquivos |
| `npm run preview` | Serve o build de produção localmente para validação |
| `npm run i18n:check` | Valida a paridade de chaves e ausência de textos vazios entre os idiomas |

---

## Configuração do Supabase

### Variáveis de Ambiente

| Variável | Escopo | Descrição |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (`.env`) | URL do seu projeto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (`.env`) | Chave pública publishable/anon (nunca utilize `service_role` no frontend) |

### Migrations de Banco e Storage

Execute os arquivos SQL em `supabase/migrations/` em ordem numérica no SQL Editor do Supabase (ou pela Supabase CLI):

1. `0001_initial_schema.sql` — Tabelas (`profiles`, `folders`, `tags`, `documents`, `document_tags`, `document_versions`, `characters`, `character_relations`, `document_characters`), triggers e políticas de Row Level Security.
2. `0002_storage_policies.sql` — Bucket privado `lorekeeper-media` (limite de 5 MB, lista de MIME types permitidos) com políticas por pasta do usuário.
3. `0003_fix_profiles_and_auth.sql` — Trigger de perfil endurecido e função RPC de verificação de disponibilidade de username.
4. `0004_fix_service_role_grants.sql` — Permissões explícitas para a Edge Function `recover-account`.

### Deploy da Edge Function de Recuperação

```bash
supabase login
supabase link --project-ref seu-project-ref
supabase functions deploy recover-account --no-verify-jwt
```

---

## Internacionalização

O Lorekeeper inicia em **inglês (`en`)** por padrão na primeira visita e oferece suporte completo a **português brasileiro (`pt-BR`)**. Os namespaces de tradução ficam em `src/i18n/locales/en/` e `src/i18n/locales/pt-BR/`.

Execute a verificação de paridade antes de realizar commits com mudanças de interface:

```bash
npm run i18n:check
```

---

## Deploy no Cloudflare Pages

1. Conecte o repositório no painel do Cloudflare Pages.
2. Configure o build:
   - **Comando de build:** `npm run build`
   - **Diretório de saída:** `dist`
3. Cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` nas variáveis de ambiente do projeto no Cloudflare Pages.
4. O roteamento SPA é tratado automaticamente por `public/_redirects` (`/* /index.html 200`).

---

## Licença

Este projeto é distribuído sob uma **Licença Customizada Baseada na MIT com Cláusula de Exclusão de Entidades** — consulte o arquivo [LICENSE](./LICENSE) para o texto integral.

---

## Autoria e Contato

Criado e mantido por **EuMuno (@eumuno)**.

<div align="center">
  <a href="mailto:brunarosasup@gmail.com">
    <img src="https://img.shields.io/badge/Email-Entre%20em%20contato-D14836?style=for-the-badge&logo=gmail&logoColor=white" alt="Entre em contato por e-mail">
  </a>
  <a href="https://ko-fi.com/Y4P324LCFD">
    <img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Me apoie no Ko-fi">
  </a>
</div>
