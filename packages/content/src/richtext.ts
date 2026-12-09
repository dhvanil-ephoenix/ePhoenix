import { z } from 'zod';
import { hrefSchema } from './href';

/**
 * Rich text: a Lexical SerializedEditorState (editorState.toJSON()) limited
 * to what the public site renders:
 *
 *   root › paragraph | heading (h2–h6) | quote | list (bullet, number)
 *          | horizontal rule | table
 *   list › listitem (which may hold a nested list)
 *   table › row › cell (header or not) › paragraphs only
 *   inline › text (bold, italic, code, strikethrough, sub/superscript) | link (Href only)
 *
 * The h1 is never part of rich text: the page title owns it.
 *
 * Anything else is refused, so a tampered or pasted payload can't bring in
 * an unrenderable node, a `javascript:` link or raw HTML. Lexical's own
 * bookkeeping fields (version, direction, indent, …) are allowed loosely.
 */

/** Lexical text format bits we allow (underline and highlight are not: they read as links). */
export const TEXT_FORMAT = {
  bold: 1,
  italic: 2,
  strikethrough: 4,
  code: 16,
  subscript: 32,
  superscript: 64
} as const;
export const ALLOWED_TEXT_FORMAT = Object.values(TEXT_FORMAT).reduce((all, bit) => all | bit, 0);
const ALLOWED_FORMAT = ALLOWED_TEXT_FORMAT;

const base = {
  version: z.number().int().optional(),
  direction: z.enum(['ltr', 'rtl']).nullable().optional(),
  indent: z.number().int().min(0).max(8).optional(),
  format: z.union([z.number(), z.string()]).optional()
};

export const richTextTextSchema = z.looseObject({
  type: z.literal('text'),
  text: z.string().max(10000),
  format: z
    .number()
    .int()
    .refine(
      (f) => (f & ~ALLOWED_FORMAT) === 0,
      'Only bold, italic, code, strikethrough, subscript and superscript text are allowed'
    )
    .optional(),
  version: z.number().int().optional(),
  detail: z.number().optional(),
  mode: z.string().optional(),
  style: z.literal('').optional()
});

export const richTextLinkSchema = z.looseObject({
  ...base,
  type: z.literal('link'),
  url: hrefSchema,
  rel: z.string().nullable().optional(),
  target: z.null().optional(),
  title: z.string().nullable().optional(),
  children: z.array(richTextTextSchema).max(200)
});

const inline = z.discriminatedUnion('type', [richTextTextSchema, richTextLinkSchema]);

export const richTextParagraphSchema = z.looseObject({
  ...base,
  type: z.literal('paragraph'),
  children: z.array(inline).max(500)
});

/** The heading levels rich text may use (the page title owns the h1). */
export const RICH_TEXT_HEADINGS = ['h2', 'h3', 'h4', 'h5', 'h6'] as const;

export const richTextHeadingSchema = z.looseObject({
  ...base,
  type: z.literal('heading'),
  tag: z.enum(RICH_TEXT_HEADINGS),
  children: z.array(inline).max(200)
});

export const richTextQuoteSchema = z.looseObject({
  ...base,
  type: z.literal('quote'),
  children: z.array(inline).max(500)
});

type ListNode = {
  type: 'list';
  listType: 'bullet' | 'number';
  tag?: 'ul' | 'ol';
  start?: number;
  children: ListItemNode[];
};
type ListItemNode = {
  type: 'listitem';
  value?: number;
  children: (z.infer<typeof inline> | ListNode)[];
};

export const richTextListItemSchema: z.ZodType<ListItemNode> = z.lazy(() =>
  z.looseObject({
    ...base,
    type: z.literal('listitem'),
    value: z.number().int().optional(),
    checked: z.undefined().optional(),
    children: z.array(z.union([inline, richTextListSchema])).max(200)
  })
) as z.ZodType<ListItemNode>;

export const richTextListSchema: z.ZodType<ListNode> = z.lazy(() =>
  z.looseObject({
    ...base,
    type: z.literal('list'),
    listType: z.enum(['bullet', 'number']),
    tag: z.enum(['ul', 'ol']).optional(),
    start: z.number().int().optional(),
    children: z.array(richTextListItemSchema).max(200)
  })
) as z.ZodType<ListNode>;

export const richTextHorizontalRuleSchema = z.looseObject({
  type: z.literal('horizontalrule'),
  version: z.number().int().optional()
});

/** Table limits: enough for a comparison or a price list, not a spreadsheet. */
export const RICH_TEXT_TABLE = { rows: 50, cells: 12, span: 12 } as const;

/**
 * A table cell: text paragraphs only (no lists, headings or nested tables). headerState marks a
 * header cell (1 row header, 2 column header, 3 both); spans are bounded; no colours.
 */
export const richTextTableCellSchema = z.looseObject({
  ...base,
  type: z.literal('tablecell'),
  headerState: z.number().int().min(0).max(3),
  colSpan: z.number().int().min(1).max(RICH_TEXT_TABLE.span).optional(),
  rowSpan: z.number().int().min(1).max(RICH_TEXT_TABLE.span).optional(),
  width: z.number().optional(),
  backgroundColor: z.null().optional(),
  children: z.array(richTextParagraphSchema).max(20)
});

export const richTextTableRowSchema = z.looseObject({
  ...base,
  type: z.literal('tablerow'),
  height: z.number().optional(),
  children: z
    .array(richTextTableCellSchema)
    .min(1)
    .max(RICH_TEXT_TABLE.cells, `A table row holds at most ${RICH_TEXT_TABLE.cells} cells`)
});

export const richTextTableSchema = z.looseObject({
  ...base,
  type: z.literal('table'),
  colWidths: z.array(z.number()).max(RICH_TEXT_TABLE.cells).optional(),
  rowStriping: z.boolean().optional(),
  frozenColumnCount: z.number().int().min(0).max(RICH_TEXT_TABLE.cells).optional(),
  frozenRowCount: z.number().int().min(0).max(RICH_TEXT_TABLE.rows).optional(),
  children: z
    .array(richTextTableRowSchema)
    .min(1)
    .max(RICH_TEXT_TABLE.rows, `A table holds at most ${RICH_TEXT_TABLE.rows} rows`)
});

const block = z.union([
  richTextParagraphSchema,
  richTextHeadingSchema,
  richTextQuoteSchema,
  richTextListSchema,
  richTextHorizontalRuleSchema,
  richTextTableSchema
]);

export const richTextSchema = z.looseObject({
  root: z.looseObject({
    ...base,
    type: z.literal('root'),
    children: z.array(block).max(1000)
  })
});

export type RichText = z.infer<typeof richTextSchema>;
export type RichTextBlockNode = z.infer<typeof block>;
export type RichTextInline = z.infer<typeof inline>;

/** An empty document (one empty paragraph), as Lexical creates it. */
export function emptyRichText(): RichText {
  return {
    root: {
      type: 'root',
      version: 1,
      direction: null,
      format: '',
      indent: 0,
      children: [
        { type: 'paragraph', version: 1, direction: null, format: '', indent: 0, children: [] }
      ]
    }
  };
}

type AnyNode = { type?: unknown; text?: unknown; children?: unknown };

function nodeText(node: AnyNode): string {
  if (node.type === 'text' && typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.children)) return '';
  const children = node.children as AnyNode[];
  // Blocks and list items are separate words; inline runs join as written.
  if (['root', 'list', 'table', 'tablerow', 'tablecell'].includes(String(node.type)))
    return children.map(nodeText).join(' ');
  return children
    .map((child) => (child.type === 'list' ? ` ${nodeText(child)}` : nodeText(child)))
    .join('');
}

/**
 * Plain text of a rich-text document, whitespace collapsed, for meta
 * descriptions, excerpts and search. Accepts null/invalid input (returns '').
 */
export function richTextToPlain(doc: unknown, maxLength?: number): string {
  if (!doc || typeof doc !== 'object' || !('root' in doc)) return '';
  const text = nodeText((doc as { root: AnyNode }).root)
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLength === undefined || text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** True when a document has no visible text. */
export function isRichTextEmpty(doc: unknown): boolean {
  return richTextToPlain(doc) === '';
}
