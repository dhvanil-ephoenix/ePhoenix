import { anchorSlug } from '@ephoenix/content';
import { Fragment, type ReactNode } from 'react';
import { safeLink } from '@/lib/links';
import { SmartLink } from './smart-link';

/**
 * Renders Lexical serialized state (as stored by the admin editor) to React elements. No HTML is
 * ever injected: every text node is a React string child, so it is escaped. Only the node types
 * the editor allows are rendered (paragraph, h2–h6, bullet/number lists, quote, link, line break,
 * horizontal rule, table, text with bold/italic/code/strikethrough/sub/superscript); anything else
 * renders its children or nothing. Links go through
 * safeLink(): same-site paths and https:// URLs only, unsafe links render as plain text.
 */

const FORMAT_BOLD = 1;
const FORMAT_ITALIC = 2;
const FORMAT_STRIKETHROUGH = 4;
const FORMAT_CODE = 16;
const FORMAT_SUBSCRIPT = 32;
const FORMAT_SUPERSCRIPT = 64;

const HEADINGS = new Set(['h2', 'h3', 'h4', 'h5', 'h6']);
/** Lexical's header states: a cell in a header row (1), in a header column (2), or both (3). */
const HEADER_ROW = 1;
const HEADER_COLUMN = 2;
/** The same bound as the editor (packages/content RICH_TEXT_TABLE.span). */
const MAX_SPAN = 12;

/** Guard against hostile, deeply nested documents. */
const MAX_DEPTH = 12;

type LexicalNode = {
  type?: unknown;
  children?: unknown;
  text?: unknown;
  format?: unknown;
  tag?: unknown;
  listType?: unknown;
  url?: unknown;
  headerState?: unknown;
  colSpan?: unknown;
  rowSpan?: unknown;
};

const span = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 1
    ? Math.min(value, MAX_SPAN)
    : undefined;

const isNode = (value: unknown): value is LexicalNode =>
  typeof value === 'object' && value !== null;

function childrenOf(node: LexicalNode): LexicalNode[] {
  return Array.isArray(node.children) ? node.children.filter(isNode) : [];
}

function renderText(node: LexicalNode, key: number): ReactNode {
  if (typeof node.text !== 'string' || node.text === '') return null;
  const format = typeof node.format === 'number' ? node.format : 0;
  let out: ReactNode = node.text;
  if (format & FORMAT_CODE) out = <code>{out}</code>;
  if (format & FORMAT_SUBSCRIPT) out = <sub>{out}</sub>;
  else if (format & FORMAT_SUPERSCRIPT) out = <sup>{out}</sup>;
  if (format & FORMAT_STRIKETHROUGH) out = <s>{out}</s>;
  if (format & FORMAT_ITALIC) out = <em>{out}</em>;
  if (format & FORMAT_BOLD) out = <strong>{out}</strong>;
  return <Fragment key={key}>{out}</Fragment>;
}

/** A heading node's tag: h2–h6, h2 for anything else. */
function headingTag(node: LexicalNode): 'h2' | 'h3' | 'h4' | 'h5' | 'h6' {
  return (typeof node.tag === 'string' && HEADINGS.has(node.tag) ? node.tag : 'h2') as
    | 'h2'
    | 'h3'
    | 'h4'
    | 'h5'
    | 'h6';
}

function renderChildren(node: LexicalNode, depth: number): ReactNode[] {
  return childrenOf(node).map((child, index) => renderNode(child, index, depth + 1));
}

function renderNode(node: LexicalNode, key: number, depth: number): ReactNode {
  if (depth > MAX_DEPTH) return null;
  switch (node.type) {
    case 'text':
      return renderText(node, key);
    case 'linebreak':
      return <br key={key} />;
    case 'paragraph': {
      const children = renderChildren(node, depth);
      return children.some((child) => child !== null) ? <p key={key}>{children}</p> : null;
    }
    case 'heading': {
      const Tag = headingTag(node);
      return <Tag key={key}>{renderChildren(node, depth)}</Tag>;
    }
    case 'horizontalrule':
      return <hr key={key} />;
    case 'table':
      return renderTable(node, key, depth);
    case 'tablerow':
      return <tr key={key}>{renderChildren(node, depth)}</tr>;
    case 'tablecell': {
      const state = typeof node.headerState === 'number' ? node.headerState : 0;
      const props = { colSpan: span(node.colSpan), rowSpan: span(node.rowSpan) };
      if (state & HEADER_ROW)
        return (
          <th key={key} scope='col' {...props}>
            {renderChildren(node, depth)}
          </th>
        );
      if (state & HEADER_COLUMN)
        return (
          <th key={key} scope='row' {...props}>
            {renderChildren(node, depth)}
          </th>
        );
      return (
        <td key={key} {...props}>
          {renderChildren(node, depth)}
        </td>
      );
    }
    case 'list': {
      const Tag = node.listType === 'number' ? 'ol' : 'ul';
      return <Tag key={key}>{renderChildren(node, depth)}</Tag>;
    }
    case 'listitem':
      return <li key={key}>{renderChildren(node, depth)}</li>;
    case 'quote':
      return <blockquote key={key}>{renderChildren(node, depth)}</blockquote>;
    case 'link':
    case 'autolink': {
      const children = renderChildren(node, depth);
      const link = safeLink(typeof node.url === 'string' ? node.url : null);
      if (!link) return <Fragment key={key}>{children}</Fragment>;
      return (
        <SmartLink key={key} href={link.href} className='m-link'>
          {children}
        </SmartLink>
      );
    }
    case 'root':
      return <Fragment key={key}>{renderChildren(node, depth)}</Fragment>;
    default:
      // Unknown block or inline node: keep its text, drop its own markup.
      return childrenOf(node).length ? (
        <Fragment key={key}>{renderChildren(node, depth)}</Fragment>
      ) : null;
  }
}

/**
 * A table: a leading row whose cells are all header-row cells becomes the <thead>; the rest is
 * the <tbody>. It sits in a scroller so a wide table never widens the page.
 */
function renderTable(node: LexicalNode, key: number, depth: number): ReactNode {
  const rows = childrenOf(node).filter((row) => row.type === 'tablerow');
  if (!rows.length) return null;
  const isHeadRow = (row: LexicalNode) => {
    const cells = childrenOf(row);
    return (
      cells.length > 0 &&
      cells.every(
        (cell) => typeof cell.headerState === 'number' && (cell.headerState & HEADER_ROW) !== 0
      )
    );
  };
  const headCount = rows.findIndex((row) => !isHeadRow(row));
  const head = headCount === -1 ? rows : rows.slice(0, headCount);
  const body = headCount === -1 ? [] : rows.slice(headCount);
  const renderRows = (list: LexicalNode[], offset: number) =>
    list.map((row, index) => renderNode(row, offset + index, depth + 1));
  return (
    <div key={key} className='hx-prose__table' role='region' tabIndex={0}>
      <table>
        {head.length ? <thead>{renderRows(head, 0)}</thead> : null}
        {body.length ? <tbody>{renderRows(body, head.length)}</tbody> : null}
      </table>
    </div>
  );
}

/** The root node of a serialized editor state, or null if the value is not one. */
export function richTextRoot(value: unknown): LexicalNode | null {
  if (!isNode(value)) return null;
  const root = (value as { root?: unknown }).root;
  return isNode(root) && root.type === 'root' ? root : null;
}

/** A section heading (h2) of a rich text body: its anchor and its words. */
export interface RichTextHeading {
  id: string;
  text: string;
}

/** Ids the page shell already uses, which a heading's anchor never takes. */
const SHELL_IDS = ['main', 'top'];

function plainText(node: LexicalNode, depth: number): string {
  if (depth > MAX_DEPTH) return '';
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
  if (node.type === 'linebreak') return ' ';
  return childrenOf(node)
    .map((child) => plainText(child, depth + 1))
    .join('');
}

/** The body's h2 headings that have words, each with an anchor unique on the page, by node. */
function sectionHeadings(root: LexicalNode): Map<LexicalNode, RichTextHeading> {
  const headings = new Map<LexicalNode, RichTextHeading>();
  const used = new Set(SHELL_IDS);
  for (const node of childrenOf(root)) {
    if (node.type !== 'heading' || headingTag(node) !== 'h2') continue;
    const text = plainText(node, 1).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const base = anchorSlug(text);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    headings.set(node, { id, text });
  }
  return headings;
}

/** A body's h2 headings in order, with the anchors `<RichText anchors>` gives them. */
export function richTextHeadings(value: unknown): RichTextHeading[] {
  const root = richTextRoot(value);
  return root ? [...sectionHeadings(root).values()] : [];
}

export function RichText({
  value,
  className,
  anchors = false
}: {
  value: unknown;
  className?: string;
  /** Gives each h2 its anchor (richTextHeadings), so a contents list can link to it. */
  anchors?: boolean;
}) {
  const root = richTextRoot(value);
  if (!root) return null;
  const headings = anchors ? sectionHeadings(root) : null;
  return (
    <div className={['hx-prose', className].filter(Boolean).join(' ')}>
      {headings
        ? childrenOf(root).map((child, index) => {
            const heading = headings.get(child);
            return heading ? (
              <h2 key={index} id={heading.id}>
                {renderChildren(child, 1)}
              </h2>
            ) : (
              renderNode(child, index, 1)
            );
          })
        : renderChildren(root, 0)}
    </div>
  );
}

/** Plain-text answers (FAQ): paragraphs split on blank lines, single newlines kept as breaks. */
export function PlainParagraphs({ text, className }: { text: string; className?: string }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return (
    <div className={className}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>
          {paragraph.split('\n').map((line, lineIndex) => (
            <Fragment key={lineIndex}>
              {lineIndex > 0 ? <br /> : null}
              {line}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
