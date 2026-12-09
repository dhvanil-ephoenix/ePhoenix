import { outlineProblems, richTextToPlain, type OutlineEntry } from '@ephoenix/content';

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface SeoInput {
  /** The H1 / visible title. */
  title: string;
  /** The <title> as search engines see it (template applied). */
  searchTitle: string;
  description: string | null;
  noindex: boolean;
  /** A share image is set on the page or as the site default. */
  hasShareImage: boolean;
  /** The page's heading outline as the site renders it (headingOutline in @ephoenix/content). */
  outline: readonly OutlineEntry[];
  /** Media ids the content uses, and the ones found in the library with alt text. */
  mediaIds: string[];
  mediaWithAlt: Set<string>;
  /** Internal links in the content, and the ones that lead nowhere. */
  internalLinks: string[];
  brokenLinks: string[];
  /** Word count of the visible text, when known. */
  words: number | null;
}

const item = (id: string, label: string, status: CheckStatus, detail: string): CheckItem => ({
  id,
  label,
  status,
  detail
});

/** The per-page SEO checklist and a 0–100 score (fail 0, warn half, pass full). */
export function seoChecklist(input: SeoInput): { items: CheckItem[]; score: number } {
  const items: CheckItem[] = [];
  const t = input.searchTitle.trim();
  items.push(
    !t
      ? item('title', 'Search title', 'fail', 'There is no title.')
      : t.length > 60
        ? item(
            'title',
            'Search title',
            'warn',
            `${t.length} characters; results cut titles near 60.`
          )
        : t.length < 15
          ? item(
              'title',
              'Search title',
              'warn',
              `Only ${t.length} characters; describe the page more fully.`
            )
          : item('title', 'Search title', 'pass', `${t.length} characters.`)
  );

  const d = input.description?.trim() ?? '';
  items.push(
    !d
      ? item(
          'description',
          'Search description',
          'fail',
          'Add one; otherwise search engines pick text themselves.'
        )
      : d.length < 70 || d.length > 160
        ? item(
            'description',
            'Search description',
            'warn',
            `${d.length} characters; aim for 70–160.`
          )
        : item('description', 'Search description', 'pass', `${d.length} characters.`)
  );

  const { h1Count, skips } = outlineProblems(input.outline);
  const h1 = input.outline.find((entry) => entry.level === 1);
  items.push(
    h1Count === 1 && h1
      ? item('h1', 'One main heading (H1)', 'pass', `“${h1.text}” is the H1.`)
      : h1Count === 0
        ? item(
            'h1',
            'One main heading (H1)',
            'fail',
            'There is no H1: give the page a title or set a heading’s tag to H1.'
          )
        : item(
            'h1',
            'One main heading (H1)',
            'fail',
            `${h1Count} H1 headings: keep one and set the others to H2 or lower.`
          )
  );
  const skip = skips[0];
  items.push(
    skip
      ? item(
          'outline',
          'Heading order',
          'warn',
          `${skip.from ? skip.from.toUpperCase() : 'Start'} → ${skip.to.toUpperCase()} at “${skip.text}”${
            skips.length > 1 ? ` and ${skips.length - 1} more` : ''
          }: go down one level at a time.`
        )
      : item('outline', 'Heading order', 'pass', 'Headings go down one level at a time.')
  );

  const missing = input.mediaIds.filter((id) => !input.mediaWithAlt.has(id));
  items.push(
    missing.length
      ? item(
          'alt',
          'Image alt text',
          'fail',
          `${missing.length} image(s) are missing from the library or have no alt text.`
        )
      : item(
          'alt',
          'Image alt text',
          'pass',
          input.mediaIds.length ? `${input.mediaIds.length} image(s), all described.` : 'No images.'
        )
  );

  items.push(
    input.brokenLinks.length
      ? item('links', 'Internal links', 'fail', `Broken: ${input.brokenLinks.join(', ')}`)
      : input.internalLinks.length === 0
        ? item('links', 'Internal links', 'warn', 'No links to other pages on the site.')
        : item(
            'links',
            'Internal links',
            'pass',
            `${input.internalLinks.length} link(s), none broken.`
          )
  );

  items.push(
    input.hasShareImage
      ? item('og', 'Share image', 'pass', 'Shown when the page is shared.')
      : item('og', 'Share image', 'warn', 'No share image on the page or in Settings.')
  );

  if (input.words !== null) {
    items.push(
      input.words < 150
        ? item(
            'length',
            'Amount of text',
            'warn',
            `About ${input.words} words; thin pages rank poorly.`
          )
        : item('length', 'Amount of text', 'pass', `About ${input.words} words.`)
    );
  }

  if (input.noindex)
    items.push(item('noindex', 'Indexing', 'warn', 'Hidden from search engines (noindex).'));

  const points = items.reduce(
    (sum, i) => sum + (i.status === 'pass' ? 1 : i.status === 'warn' ? 0.5 : 0),
    0
  );
  return { items, score: Math.round((points / items.length) * 100) };
}

/** Internal paths and media ids in stored content (sections or a rich-text body). */
export function contentRefs(content: unknown): { links: string[]; media: string[]; words: number } {
  const links = new Set<string>();
  const media = new Set<string>();
  const texts: string[] = [];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MEDIA_KEYS = new Set([
    'image',
    'cover_media_id',
    'og_image_media_id',
    'logo_media_id',
    'avatar_media_id',
    'photo_media_id'
  ]);
  const walk = (value: unknown, key: string | null) => {
    if (typeof value === 'string') {
      if ((key === 'href' || key === 'url') && value.startsWith('/') && !value.startsWith('//'))
        links.add(value);
      else if (key && MEDIA_KEYS.has(key) && UUID.test(value)) media.add(value);
      else if (
        key &&
        ![
          'id',
          'type',
          'variant',
          'icon',
          'imageSide',
          'tag',
          'headingTag',
          'headingSize',
          'itemTag',
          'listType',
          'direction',
          'format',
          'mode'
        ].includes(key)
      ) {
        texts.push(value);
      }
      return;
    }
    if (Array.isArray(value)) return value.forEach((v) => walk(v, key));
    if (value && typeof value === 'object') {
      if ('root' in (value as object)) texts.push(richTextToPlain(value));
      else for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  walk(content, null);
  const words = texts.join(' ').split(/\s+/).filter(Boolean).length;
  return { links: [...links], media: [...media], words };
}
