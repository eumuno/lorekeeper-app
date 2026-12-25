# Lorekeeper

> **Idioma / Language:** [English](./README.md) | **Português (Brasil)**

Uma biblioteca web pessoal, aconchegante e bilíngue (**inglês** como padrão + **português brasileiro**) para organizar fichas de personagens de fanfics, documentos Markdown, universos ficcionais e notas de worldbuilding — projetada para funcionar **100% em planos gratuitos** (Supabase + Cloudflare Pages).

---

## Visão Geral e Stack 100% Gratuita

O Lorekeeper funciona sem servidor pago, sem APIs pagas e sem depender de assinaturas:

| Camada | Tecnologia | Finalidade |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | Aplicação SPA rápida e moderna |
| Estilização e Ícones | Tailwind CSS v4, Lucide React, Fontsource | Interface literária aconchegante, temas claro e escuro, suporte completo a acentos |
| Internacionalização | `i18next` + `react-i18next` | Troca instantânea (`en` padrão, `pt-BR`), chaves tipadas, formatação `Intl` |
| Editor Markdown | CodeMirror 6 | Modos Código / Visualização / Dividido, destaque de sintaxe, barra de ferramentas, `Ctrl+S` / `Ctrl+F` |
| Renderização Segura | `markdown-it` + `DOMPurify` | Markdown completo + HTML inline seguro (`<u>`, `<mark>`, `<details>`, `<kbd>`, `<sup>`, `<sub>`) |
| Backup no Cliente | `JSZip` | Exportação completa da biblioteca em `.zip` direto no navegador |
| Banco, Auth e Storage | Supabase (Plano Gratuito) | PostgreSQL com RLS, autenticação username-only, Edge Function de recuperação, Storage privado |
| Hospedagem | Cloudflare Pages (Plano Gratuito) | Hospedagem estática global com deploy automático via GitHub |

---

## Funcionalidades Implementadas

- **Autenticação apenas com nome de usuário:** Cadastro e login usando somente `username` e senha (sem e-mail nem telefone), com código de recuperação único de alta entropia validado por uma Supabase Edge Function com proteção contra força bruta.
- **Interface Bilíngue (`en` padrão + `pt-BR`):** Troca de idioma instantânea sem perder texto em edição, salva no `localStorage` e sincronizada com `profiles.language`.
- **Dashboard e Biblioteca:** Saudação por horário, contadores, continuar editando, documentos e personagens recentes, favoritos, pastas aninhadas, tags coloridas e lixeira com restauração.
- **Editor Markdown + HTML Inline:** CodeMirror 6 com modos Código, Visualização e Dividido, barra de ferramentas, autosave (~1s) + rascunho local offline, histórico de versões com restauração, importação `.md` (seletor e arrastar/soltar), exportação `.md` e exportação em PDF otimizada para impressão.
- **Fichas de Personagens:** Área dedicada (`/characters`) com visualização em grade e lista, busca insensível a acentos, filtros por pasta, tag, universo/fandom e favoritos, ordenação localizada (`Intl.Collator`), 20 campos opcionais, campos personalizados, notas livres em Markdown, visualização editorial e upload de imagem de referência no Storage privado via Signed URLs.
- **Backup Geral em ZIP:** Exportação `.zip` 100% no cliente contendo todos os documentos `.md` organizados por pasta, fichas de personagens em JSON e Markdown legível, `metadata.json` independente de idioma e um `README.md` no idioma ativo.

---

## Como Instalar e Rodar Localmente

### Pré-requisitos

- Node.js 20+ (LTS recomendado) e `npm`
- Git
- Uma conta gratuita no [Supabase](https://supabase.com)

### 1. Clonar e instalar dependências

```bash
git clone https://github.com/SEU_USUARIO/lorekeeper-app.git
cd lorekeeper-app
npm install
```

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env`:

```bash
cp .env.example .env
```

Preencha com a URL e a chave pública (`publishable` / `anon`) do seu projeto Supabase:

```env
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLISHABLE_OU_ANON_DO_SUPABASE
```

> **Segurança:** Nunca coloque a chave `service_role` no `.env` ou em variáveis com prefixo `VITE_`. O arquivo `.env` já está no `.gitignore`.

### 3. Executar e validar localmente

```bash
# Iniciar servidor de desenvolvimento
npm run dev

# Verificar tipagem TypeScript
npm run typecheck

# Verificar consistência de todas as chaves de tradução (en vs pt-BR)
npm run i18n:check

# Gerar build de produção (saída na pasta dist/)
npm run build

# Visualizar o build de produção localmente
npm run preview
```

---

## Configuração do Projeto Gratuito no Supabase (Passo a Passo)

1. **Crie um projeto gratuito** no [Painel do Supabase](https://supabase.com/dashboard).
2. **Desative a confirmação de e-mail** (obrigatório, pois o Lorekeeper usa autenticação apenas por username com identificadores sintéticos `.invalid` e não coleta e-mails reais):
   - Acesse **Authentication → Providers → Email**.
   - Desative (**OFF**) a opção **Confirm email**.
   - Clique em **Save**.
3. **Execute todas as migrations SQL na ordem exata** em **SQL Editor → New query**:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_storage_policies.sql`
   - `supabase/migrations/0003_fix_profiles_and_auth.sql`
   - `supabase/migrations/0004_fix_service_role_grants.sql`
4. **Confira RLS e o Bucket Privado**:
   - Em **Table Editor**, verifique se o RLS está ativado em `profiles`, `folders`, `documents`, `characters`, `tags`, `document_tags`, `character_tags`, `document_versions`, `user_recovery_codes` e `auth_rate_limits`.
   - Em **Storage → Buckets**, confirme que o bucket `lorekeeper-media` existe com **Public = OFF** (privado). As imagens de personagens ficam em `<auth.uid()>/...` e são exibidas exclusivamente por meio de Signed URLs autenticadas.
5. **Faça o deploy da Edge Function de recuperação de conta** (usando a [Supabase CLI](https://supabase.com/docs/guides/cli)):
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase functions deploy recover-account --no-verify-jwt
   ```
   > A flag `--no-verify-jwt` é necessária porque quem está recuperando a conta ainda não está autenticado. A validação do username + hash do código de recuperação, o limite de tentativas e a rotação do código acontecem 100% no servidor.
6. **Copie suas chaves públicas**:
   - Em **Project Settings → API**, copie a **Project URL** (`VITE_SUPABASE_URL`) e a **Publishable / anon key** (`VITE_SUPABASE_PUBLISHABLE_KEY`).

---

## Arquitetura i18n e Como Adicionar Novos Idiomas

O inglês (`en`) é sempre o idioma padrão na primeira visita (o aplicativo não detecta automaticamente o idioma do navegador). As traduções ficam em `src/i18n/locales/<idioma>/`, organizadas por namespace (`common`, `auth`, `dashboard`, `documents`, `characters`, `editor`, `export`, `settings`, `errors`).

Para adicionar um novo idioma (por exemplo, espanhol `es`):

1. Copie a pasta `src/i18n/locales/en/` para `src/i18n/locales/es/` e traduza todos os arquivos JSON.
2. Adicione o novo idioma (com seu endônimo, ex.: `"Español"`) em `SUPPORTED_LANGUAGES` no arquivo `src/i18n/languages.ts`.
3. Importe e registre os novos arquivos de tradução em `src/i18n/index.ts`.
4. Crie uma nova migration SQL idempotente em `supabase/migrations/` atualizando a constraint `profiles_language_supported` (e `handle_new_user()`) para aceitar o novo código de idioma.
5. Rode o script de verificação para garantir que não há chaves ausentes, extras ou vazias:
   ```bash
   npm run i18n:check
   ```

---

## Como Publicar Gratuitamente no Cloudflare Pages

1. Envie o repositório para o GitHub (branch de produção: `main`).
2. No [Painel da Cloudflare](https://dash.cloudflare.com/), acesse **Workers & Pages → Create → Pages → Connect to Git**.
3. Selecione o repositório no GitHub e configure o build:
   - **Production branch:** `main`
   - **Framework preset:** `Vite` (ou `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Adicione as **Variáveis de Ambiente** (em Production e, se desejar, em Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
5. **Regra SPA (`_redirects`) para evitar erro 404:**
   - O arquivo `public/_redirects` já está incluído no projeto com:
     ```text
     /* /index.html 200
     ```
   - Durante o `npm run build`, o Vite copia esse arquivo para `dist/_redirects`, garantindo que recarregar rotas diretas como `/documents/:id` ou `/characters/:id` funcione normalmente sem erro 404.
6. Clique em **Save and Deploy**. A partir daí, cada push na branch `main` publica automaticamente a versão atualizada do Lorekeeper.

---

## Resumo de Segurança e Privacidade

- Todos os dados do usuário são isolados por conta com **Row Level Security (`auth.uid()`)** no PostgreSQL.
- Senhas são gerenciadas exclusivamente pelo Supabase Auth.
- Códigos de recuperação são exibidos uma única vez e armazenados apenas como hash SHA-256 com salt em tabela restrita inacessível ao cliente.
- Todo HTML renderizado a partir de Markdown passa por sanitização com `DOMPurify`, preservando o Markdown original no banco.
- Imagens de personagens ficam em bucket **privado** no Supabase Storage e são carregadas somente via Signed URLs temporárias.
