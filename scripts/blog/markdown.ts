import fs from 'fs';
import path from 'path';
import type { Element, Root as HastRoot } from 'hast';
import type { Root as MdastRoot, RootContent } from 'mdast';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import sharp from 'sharp';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { ORDER_MESSAGE, whatsappLink } from '../../src/config';
import { PAGES, SITE_URL } from '../../src/content/seo';

// An article's (or a legal page's) Markdown body → HTML, checking it on the way (docs/blog.md
// lists the rules). Plain Markdown plus GitHub's tables and task lists, and directives; an
// article may use these two:
//
//   :::whatsapp{message="Halo Nice Mice, …" label="Tanya lewat WhatsApp"}
//   Text of the box.
//   :::
//   A WhatsApp box; both attributes optional (message: the usual order message).
//
//   ::demo{theme="friends"}
//   A card linking to the theme's demo, /template/friends (a page in src/content/seo.ts).
//
// and a legal page (content/pages/<slug>.md) this one:
//
//   :::singkatnya
//   A paragraph or a list.
//   :::
//   The section's summary in a box, labelled "Singkatnya".
//
// Headings get ids, images their size (read from the file), lazy loading; outbound links
// rel="noopener". Raw HTML isn't rendered.

export interface Issues {
  fail(message: string): void;
  warn(message: string): void;
}

export interface RenderedBody {
  html: string;
  words: number;
  /** Every link to a page of the site, as a path: '/', '/template/friends', '/blog/x'. */
  internalLinks: string[];
  /** Image paths, '/images/blog/…'. */
  images: string[];
  /** The H2s that start with a number ("1. Persetujuan"), with their ids: a legal page's table of contents. */
  numberedHeadings: { id: string; text: string }[];
}

export type Directive = 'whatsapp' | 'demo' | 'singkatnya';

export interface RenderOptions {
  /** The directives this kind of page may use; any other stops the build. */
  directives: readonly Directive[];
  /** Wrap each table in a box that scrolls sideways (and can be scrolled with the keyboard). */
  scrollTables?: boolean;
}

export const ARTICLE_OPTIONS: RenderOptions = { directives: ['whatsapp', 'demo'] };
export const LEGAL_OPTIONS: RenderOptions = { directives: ['singkatnya'], scrollTables: true };

const directiveName = (name: string) => (name === 'demo' ? `::${name}` : `:::${name}`);

export const PUBLIC_DIR = path.resolve('public');

/** Width and height of an image in public/, or undefined when the file is missing. */
export async function imageSize(src: string) {
  const file = path.join(PUBLIC_DIR, src);
  if (!fs.existsSync(file)) return undefined;
  const { width, height } = await sharp(file).metadata();
  return width && height ? { width, height } : undefined;
}

/**
 * The site path a link points to, or undefined for links elsewhere and for jumps within the
 * page ('#bagian'). '/#harga' → '/'.
 */
export function internalPath(href: string): string | undefined {
  if (!href.startsWith('/') && !href.startsWith(`${SITE_URL}/`) && href !== SITE_URL) return undefined;
  const url = new URL(href, `${SITE_URL}/`);
  if (url.origin !== SITE_URL) return undefined; // '//elsewhere.com'
  return url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
}

/** An element's text, as shown. */
const textOf = (node: HastRoot | Element): string =>
  node.children.map((child) => (child.type === 'text' ? child.value : child.type === 'element' ? textOf(child) : '')).join('');

const DEMO_TITLE_SUFFIX = / \| Nice Mice$/;

/** The alt text that marks a body image as decorative: ![""](/images/blog/…) → alt="". */
const DECORATIVE_ALT = '""';
const ALT_MAX = 250; // about two sentences

/** The alt text rules a build can check (docs/blog.md, "Alt text"); the rest are for the writer. */
export function checkAlt(alt: string, where: string, issues: Issues) {
  const first = /^\s*(gambar|foto|ilustrasi|image|picture|photo)\b/i.exec(alt);
  if (first) issues.warn(`${where}: alt text starts with "${first[1]}"; screen readers already say it's an image, describe what it shows or means instead`);
  if (alt.length > ALT_MAX) issues.warn(`${where}: alt text is ${alt.length} characters; keep it to 1-2 sentences (under ${ALT_MAX})`);
  if (/\.(webp|jpe?g|png|gif|svg|avif)\b/i.test(alt)) issues.warn(`${where}: alt text looks like a file name ("${alt}")`);
}

/** `firstLine`: the body's first line in the file, after the frontmatter, so messages name the file's lines. */
export async function renderBody(markdown: string, issues: Issues, firstLine = 1, options: RenderOptions = ARTICLE_OPTIONS): Promise<RenderedBody> {
  const line = (node: { position?: { start: { line: number } } }) => `line ${(node.position?.start.line ?? 1) + firstLine - 1}`;
  const internalLinks: string[] = [];
  const images: string[] = [];
  const numberedHeadings: RenderedBody['numberedHeadings'] = [];
  let words = 0;
  const allowed = (name: string) => (options.directives as readonly string[]).includes(name);
  const known = options.directives.map(directiveName).join(' and ');

  // Markdown checks, and the directives turned into the elements they stand for.
  const checkAndExpand = () => (tree: MdastRoot) => {
    let previousDepth = 1; // the page's H1, from the title
    visit(tree, (node, index, parent) => {
      switch (node.type) {
        case 'heading':
          if (node.depth === 1) issues.fail(`${line(node)}: the body has an H1 ("# …"); the title is the page's only H1, start sections at "## "`);
          else if (node.depth > previousDepth + 1) issues.warn(`${line(node)}: heading jumps from H${previousDepth} to H${node.depth}`);
          previousDepth = node.depth;
          break;
        case 'image':
          // ![""](…) marks a decorative image: alt="" on purpose, so screen readers skip it.
          if (node.alt?.trim() === DECORATIVE_ALT) node.alt = '';
          else if (!node.alt?.trim()) issues.fail(`${line(node)}: image ${node.url} has no alt text ("![description](${node.url})", or ![""](${node.url}) if it's only decoration)`);
          else checkAlt(node.alt, `${line(node)}: image ${node.url}`, issues);
          if (!node.url.startsWith('/images/blog/')) issues.fail(`${line(node)}: image ${node.url} must be a file in public/images/blog/, written /images/blog/<file>`);
          images.push(node.url);
          break;
        case 'link': {
          const internal = internalPath(node.url);
          if (internal) internalLinks.push(internal);
          break;
        }
        case 'text':
          words += node.value.split(/\s+/).filter(Boolean).length;
          break;
        case 'html':
          issues.warn(`${line(node)}: raw HTML isn't shown on the page ("${node.value.slice(0, 40)}")`);
          break;
        case 'textDirective': {
          // "Catatan:penting" reads as a directive; put the text back.
          if (parent && index !== undefined) {
            const label = node.children.map((child) => ('value' in child ? child.value : '')).join('');
            parent.children.splice(index, 1, { type: 'text', value: `:${node.name}${label ? `[${label}]` : ''}` } as RootContent & { type: 'text' });
          }
          break;
        }
        case 'containerDirective':
          if (node.name === 'singkatnya' && allowed('singkatnya')) {
            // A box with its label first, so it reads "Singkatnya: …" to screen readers too.
            node.data = { hName: 'div', hProperties: { className: ['legal-summary'] } };
            node.children.unshift({
              type: 'paragraph',
              data: { hProperties: { className: ['legal-summary-label'] } },
              children: [{ type: 'text', value: 'Singkatnya' }],
            });
            break;
          }
          if (node.name !== 'whatsapp' || !allowed('whatsapp')) {
            issues.fail(`${line(node)}: unknown directive ":::${node.name}" (this page can use ${known})`);
            break;
          }
          {
            const href = whatsappLink(node.attributes?.message || ORDER_MESSAGE);
            node.data = { hName: 'aside', hProperties: { className: ['blog-cta'] } };
            if (href) {
              node.children.push({
                type: 'paragraph',
                children: [
                  {
                    type: 'link',
                    url: href,
                    children: [{ type: 'text', value: node.attributes?.label || 'Chat lewat WhatsApp' }],
                    data: {
                      hProperties: {
                        className: ['button', 'button-primary'],
                        target: '_blank',
                        rel: ['noopener', 'noreferrer'],
                        dataWaButton: 'blog_inline',
                      },
                    },
                  },
                ],
              });
            }
          }
          break;
        case 'leafDirective': {
          if (node.name !== 'demo' || !allowed('demo')) {
            issues.fail(`${line(node)}: unknown directive "::${node.name}" (this page can use ${known})`);
            break;
          }
          const theme = node.attributes?.theme ?? '';
          const demo = `/template/${theme}`;
          if (!Object.hasOwn(PAGES, demo)) {
            const themes = Object.keys(PAGES).filter((p) => p.startsWith('/template/')).map((p) => p.slice('/template/'.length));
            issues.fail(`${line(node)}: ::demo{theme="${theme}"} isn't a theme with a demo (${themes.join(', ')})`);
            break;
          }
          internalLinks.push(demo);
          node.data = { hName: 'a', hProperties: { className: ['blog-demo'], href: demo } };
          node.children = [
            { type: 'emphasis', data: { hName: 'span', hProperties: { className: ['blog-demo-kicker'] } }, children: [{ type: 'text', value: 'Coba demonya' }] },
            { type: 'strong', children: [{ type: 'text', value: PAGES[demo].title.replace(DEMO_TITLE_SUFFIX, '') }] },
            { type: 'emphasis', data: { hName: 'span', hProperties: { className: ['blog-demo-more'] } }, children: [{ type: 'text', value: 'Lihat demo →' }] },
          ];
          break;
        }
      }
    });
  };

  // Image sizes and lazy loading (the cover above the body is the page's first image), and
  // rel="noopener" on links leaving the site.
  const finishElements = () => async (tree: HastRoot) => {
    const imgs: Element[] = [];
    visit(tree, 'element', (el, index, parent) => {
      if (el.tagName === 'img') imgs.push(el);
      if (el.tagName === 'h2' && typeof el.properties.id === 'string') {
        const text = textOf(el).trim();
        if (/^\d+\.\s/.test(text)) numberedHeadings.push({ id: el.properties.id, text });
      }
      if (el.tagName === 'table' && options.scrollTables && parent && index !== undefined) {
        // Named by its column headings, since a focusable region needs a name.
        const columns: string[] = [];
        visit(el, 'element', (cell) => void (cell.tagName === 'th' && columns.push(textOf(cell).trim())));
        parent.children[index] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['legal-table'], role: 'region', tabIndex: 0, ariaLabel: `Tabel: ${columns.join(', ')}` },
          children: [el],
        };
        return 'skip';
      }
      if (el.tagName === 'a' && typeof el.properties.href === 'string' && /^https?:/.test(el.properties.href) && !internalPath(el.properties.href)) {
        el.properties.rel ??= ['noopener'];
      }
    });
    for (const img of imgs) {
      const src = String(img.properties.src);
      const size = src.startsWith('/images/blog/') ? await imageSize(src) : undefined;
      if (src.startsWith('/images/blog/') && !size) issues.fail(`image ${src} not found in public${src}`);
      Object.assign(img.properties, size ?? {}, { loading: 'lazy', decoding: 'async' });
    }
  };

  const html = String(
    await unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkDirective)
      .use(checkAndExpand)
      .use(remarkRehype)
      .use(rehypeSlug)
      .use(finishElements)
      .use(rehypeStringify)
      .process(markdown),
  );

  return { html, words, internalLinks, images, numberedHeadings };
}
