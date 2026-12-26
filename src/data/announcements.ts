// Author: EuMuno (@eumuno)

import type { SupportedLanguage } from '../i18n/languages';

export type AnnouncementCategory = 'feature' | 'fix' | 'update';

export type AnnouncementIllustrationKey =
  | 'd20'
  | 'sparkles'
  | 'cat-quill'
  | 'potion';

export interface AnnouncementLocaleContent {
  title: string;
  intro: string;
  highlights: string[];
  outro?: string;
}

export interface DevAnnouncement {
  id: string;
  /** ISO 8601 date string (e.g. "2026-12-26T12:00:00Z") */
  publishedAt: string;
  category: AnnouncementCategory;
  illustration: AnnouncementIllustrationKey;
  content: Record<SupportedLanguage, AnnouncementLocaleContent>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Login modal only shows the most recent announcement from the last 7 days. */
export const MODAL_WINDOW_DAYS = 7;

/** The public /updates page keeps announcements visible for 60 days. */
export const PAGE_WINDOW_DAYS = 60;

/**
 * Dev announcements list.
 * To publish a new update, add a new entry at the top with a unique `id`,
 * ISO `publishedAt`, category, illustration key, and casual EN + PT-BR copy.
 */
export const DEV_ANNOUNCEMENTS: readonly DevAnnouncement[] = [
  {
    id: '2026-12-26-d20-character-sheet-polish',
    publishedAt: '2026-12-26T12:00:00Z',
    category: 'update',
    illustration: 'd20',
    content: {
      en: {
        title: 'I rolled a 20 for this one',
        intro:
          'Whenever I fix one thing in Lorekeeper, I roll an imaginary d20 and hope I haven’t broken three others. This time I got to spend a little extra time on character sheets.',
        highlights: [
          'Once a sheet is in your library, it saves as you type and keeps your edits when you switch tabs. Ctrl+S and Cmd+S work there, too.',
          'You can save a character sheet as a PDF. Library ZIP backups now include your reference images, too.',
          'Long fields on a character sheet stay the same size. Scroll inside the field to read or edit the rest.',
          'You can check off Markdown tasks right in the document preview.',
          'The Markdown guide is in the footer. I also smoothed out the animations for theme changes, menus, dialogs, and buttons.',
        ],
        outro:
          'If you spot a bug I missed, send me a note from the Contact page.',
      },
      'pt-BR': {
        title: 'Dessa vez tirei 20',
        intro:
          'Quando mexo no Lorekeeper, rolo um d20 imaginário e torço pra consertar uma coisa sem quebrar outras três. Dessa vez deu pra cuidar de uns detalhes nas fichas de personagem.',
        highlights: [
          'Depois que a ficha entra na biblioteca, ela salva enquanto você escreve e mantém as alterações quando você troca de aba. Ctrl+S e Cmd+S também funcionam nela.',
          'Dá pra salvar a ficha em PDF. As imagens de referência agora vão junto no ZIP da biblioteca.',
          'Os campos longos da ficha ficam no mesmo tamanho. Role dentro do campo pra ler ou editar o resto.',
          'Dá pra marcar e desmarcar tarefas em Markdown direto na visualização do documento.',
          'O guia de Markdown tá no rodapé. Também deixei mais suaves as animações da troca de tema, dos menus, dos avisos e dos botões.',
        ],
        outro:
          'Se achar algum bug que passou batido, me avisa pela página de Contato.',
      },
    },
  },
];

function getSortedAnnouncements(): DevAnnouncement[] {
  return [...DEV_ANNOUNCEMENTS].sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

/**
 * Returns all announcements published within the last 60 days,
 * sorted from newest to oldest.
 */
export function getVisibleUpdates(now: Date = new Date()): DevAnnouncement[] {
  const nowMs = now.getTime();
  const maxAgeMs = PAGE_WINDOW_DAYS * DAY_MS;

  return getSortedAnnouncements().filter((item) => {
    const publishedMs = new Date(item.publishedAt).getTime();
    if (Number.isNaN(publishedMs)) return false;
    const ageMs = nowMs - publishedMs;
    // Allow up to 24h of timezone skew on the publish day, expire after 60 days
    return ageMs >= -DAY_MS && ageMs <= maxAgeMs;
  });
}

/**
 * Returns ONLY the single most recent announcement published within the last
 * 7 days, or null when none qualifies. Never stacks multiple modals.
 */
export function getLatestModalAnnouncement(
  now: Date = new Date()
): DevAnnouncement | null {
  const nowMs = now.getTime();
  const maxAgeMs = MODAL_WINDOW_DAYS * DAY_MS;

  for (const item of getSortedAnnouncements()) {
    const publishedMs = new Date(item.publishedAt).getTime();
    if (Number.isNaN(publishedMs)) continue;
    const ageMs = nowMs - publishedMs;
    if (ageMs >= -DAY_MS && ageMs <= maxAgeMs) {
      return item;
    }
  }

  return null;
}
