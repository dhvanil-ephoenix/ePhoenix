import { ALLOWED_TEXT_FORMAT, hrefSchema } from '@ephoenix/content';
import { LinkNode } from '@lexical/link';
import { ListNode } from '@lexical/list';
import { HeadingNode } from '@lexical/rich-text';
import { TableCellNode } from '@lexical/table';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $createTextNode,
  $isElementNode,
  $isParagraphNode,
  COMMAND_PRIORITY_HIGH,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  LineBreakNode,
  TabNode,
  TextNode,
  type LexicalEditor
} from 'lexical';

const ALLOWED_FORMAT = ALLOWED_TEXT_FORMAT;

/**
 * Keeps the editor inside what richTextSchema accepts, so pasted content
 * from Word, Docs or the web can always be saved:
 *
 * - H1 → H2 (the page title owns the h1)
 * - Shift+Enter makes a new paragraph; a pasted line break becomes a space
 * - tabs become spaces; check lists become bullet lists
 * - underline and highlight are dropped (other formats kept); inline styles cleared
 * - a table cell keeps text paragraphs only (a pasted list or heading becomes a paragraph) and
 *   never a background colour or a merged span
 * - a link to anything but a site path or https:// URL becomes plain text
 *
 * Returns the unregister function.
 */
export function registerNormalize(editor: LexicalEditor): () => void {
  return mergeRegister(
    editor.registerCommand(
      INSERT_LINE_BREAK_COMMAND,
      () => editor.dispatchCommand(INSERT_PARAGRAPH_COMMAND, undefined),
      COMMAND_PRIORITY_HIGH
    ),
    editor.registerNodeTransform(HeadingNode, (node) => {
      if (node.getTag() === 'h1') node.setTag('h2');
    }),
    editor.registerNodeTransform(TableCellNode, (cell) => {
      if (cell.getBackgroundColor() !== null) cell.setBackgroundColor(null);
      if (cell.getColSpan() !== 1) cell.setColSpan(1);
      if (cell.getRowSpan() !== 1) cell.setRowSpan(1);
      for (const child of cell.getChildren()) {
        if ($isParagraphNode(child)) continue;
        const paragraph = $createParagraphNode();
        paragraph.append($createTextNode(child.getTextContent()));
        child.replace(paragraph);
      }
      if (cell.getChildrenSize() === 0) cell.append($createParagraphNode());
    }),
    editor.registerNodeTransform(LineBreakNode, (node) => {
      node.replace($createTextNode(' '));
    }),
    editor.registerNodeTransform(TabNode, (node) => {
      node.replace($createTextNode(' '));
    }),
    editor.registerNodeTransform(TextNode, (node) => {
      const format = node.getFormat();
      if ((format & ~ALLOWED_FORMAT) !== 0) node.setFormat(format & ALLOWED_FORMAT);
      if (node.getStyle() !== '') node.setStyle('');
    }),
    editor.registerNodeTransform(ListNode, (node) => {
      if (node.getListType() === 'check') node.setListType('bullet');
    }),
    editor.registerNodeTransform(LinkNode, (node) => {
      if (node.getTarget()) node.setTarget(null);
      if (hrefSchema.safeParse(node.getURL()).success) return;
      for (const child of node.getChildren()) node.insertBefore(child);
      node.remove();
    })
  );
}
