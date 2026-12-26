// Author: EuMuno (@eumuno)

import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';

type MarkdownItInstance = InstanceType<typeof MarkdownIt>;

/**
 * Lightweight markdown-it plugin that converts GitHub-style task lists
 * (`- [ ] item` and `- [x] item`) into accessible disabled checkboxes.
 */
function taskListPlugin(md: MarkdownItInstance): void {
  md.core.ruler.after('inline', 'lorekeeper_task_lists', (state) => {
    const tokens = state.tokens;

    for (let i = 2; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token.type !== 'inline' || !token.children || token.children.length === 0) {
        continue;
      }

      const prevToken = tokens[i - 1];
      const prevPrevToken = tokens[i - 2];
      if (prevToken.type !== 'paragraph_open' || prevPrevToken.type !== 'list_item_open') {
        continue;
      }

      const firstChild = token.children[0];
      if (firstChild.type !== 'text') {
        continue;
      }

      const match = firstChild.content.match(/^\[([ xX])\]\s+/);
      if (!match) {
        continue;
      }

      const isChecked = match[1].toLowerCase() === 'x';
      firstChild.content = firstChild.content.slice(match[0].length);

      const checkboxToken = new state.Token('html_inline', '', 0);
      checkboxToken.content = isChecked
        ? '<input type="checkbox" class="lk-task-checkbox" checked disabled />'
        : '<input type="checkbox" class="lk-task-checkbox" disabled />';

      token.children.unshift(checkboxToken);
      prevPrevToken.attrJoin('class', 'lk-task-item');
    }
  });
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: true,
  typographer: false,
});

md.use(taskListPlugin);

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'del',
  's',
  'strike',
  'u',
  'mark',
  'sup',
  'sub',
  'kbd',
  'small',
  'abbr',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'details',
  'summary',
  'div',
  'span',
  'input',
];

const ALLOWED_ATTR = [
  'href',
  'title',
  'alt',
  'src',
  'width',
  'height',
  'class',
  'id',
  'open',
  'align',
  'colspan',
  'rowspan',
  'start',
  'type',
  'checked',
  'disabled',
  'target',
  'rel',
  'lang',
  'dir',
];

const FORBID_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'button',
  'textarea',
  'select',
  'option',
  'meta',
  'link',
  'base',
  'svg',
  'math',
];

let hooksRegistered = false;

function ensurePurifyHooks(): void {
  if (hooksRegistered || typeof window === 'undefined') return;
  hooksRegistered = true;

  // Allow <input> solely as disabled task-list checkboxes
  DOMPurify.addHook('uponSanitizeElement', (node) => {
    if (node instanceof HTMLInputElement) {
      if (node.getAttribute('type') !== 'checkbox') {
        node.parentNode?.removeChild(node);
        return;
      }
      node.setAttribute('disabled', '');
    }
  });

  // Harden external links to prevent reverse tabnabbing
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node instanceof HTMLAnchorElement) {
      const href = node.getAttribute('href') ?? '';
      if (/^https?:\/\//i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

/**
 * Renders raw Markdown (with safe inline HTML such as <u>, <mark>, <sup>, <sub>,
 * <details>, <summary>, <kbd>, <br>) into sanitized HTML for preview/print only.
 * Never mutates or replaces the stored raw Markdown source.
 */
export function renderSafeMarkdown(rawMarkdown: string): string {
  if (!rawMarkdown) return '';
  ensurePurifyHooks();

  const renderedHtml = md.render(rawMarkdown);
  return DOMPurify.sanitize(renderedHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|\/|#)/i,
  });
}
