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
        title: 'Rolled a D20 and shipped a new update',
        intro:
          'Every time I touch the code to add something or fix a bug, I roll a mental D20 hoping it does not break three other things along the way. Looks like it landed well this time! Here is what is new in Lorekeeper:',
        highlights: [
          'Character sheets now autosave as you type, support Ctrl+S (or Cmd+S), and no longer lose your work when you switch browser tabs.',
          'You can now export any character sheet as a PDF, and full .zip backups include your character reference images too.',
          'Long text fields on character sheets now have a fixed height with internal scrolling instead of awkward resize handles.',
          'Markdown task lists are now interactive, so you can check items off straight from the preview.',
          'There is now a Markdown Guide in the footer, along with smoother transitions for theme switching, menus, modals, and buttons.',
        ],
        outro:
          'If you still spot a bug hiding somewhere, let me know through the Contact page and I will roll again.',
      },
      'pt-BR': {
        title: 'Rolei um D20 e saiu atualização nova',
        intro:
          'Toda vez que eu mexo no código pra adicionar algo ou arrumar um bug, eu rolo um D20 mental torcendo pra não quebrar outras três coisas no caminho. Dessa vez deu bom! Olha o que entrou no Lorekeeper:',
        highlights: [
          'As fichas de personagem agora salvam sozinhas enquanto você escreve, aceitam Ctrl+S (ou Cmd+S) e não perdem mais nada se você trocar de aba.',
          'Agora dá pra baixar qualquer ficha de personagem em PDF, e o backup em .zip passou a incluir as imagens de referência dos personagens.',
          'Os campos de texto longo da ficha agora têm tamanho fixo e rolagem interna, sem aquela alça de redimensionar bagunçando o layout.',
          'As listas de tarefas em Markdown ficaram interativas: você pode marcar e desmarcar direto na visualização.',
          'Entrou um Guia de Markdown no rodapé e as transições do tema, menus, modais e botões ficaram mais suaves.',
        ],
        outro:
          'Se achar algum bug perdido por aí, pode me avisar pela página de Contato que eu pego o dado de novo.',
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
