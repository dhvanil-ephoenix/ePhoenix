'use client';

import { hrefSchema } from '@ephoenix/content';
import { $isLinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import {
  $isListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  ListNode,
  REMOVE_LIST_COMMAND
} from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { INSERT_HORIZONTAL_RULE_COMMAND } from '@lexical/react/LexicalHorizontalRuleNode';
import {
  $createHeadingNode,
  $createQuoteNode,
  $isHeadingNode,
  $isQuoteNode,
  type HeadingTagType
} from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import { $isTableCellNode, INSERT_TABLE_COMMAND } from '@lexical/table';
import { $getNearestNodeOfType } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  FORMAT_TEXT_COMMAND,
  type TextFormatType
} from 'lexical';
import { useCallback, useEffect, useId, useState } from 'react';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Heading = 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type Block = 'paragraph' | Heading | 'quote' | 'ul' | 'ol';
type Format = 'bold' | 'italic' | 'code' | 'strikethrough' | 'subscript' | 'superscript';

const HEADING_BUTTONS = [
  { tag: 'h2', label: 'Heading 2', icon: 'heading2' },
  { tag: 'h3', label: 'Heading 3', icon: 'heading3' },
  { tag: 'h4', label: 'Heading 4', icon: 'heading4' },
  { tag: 'h5', label: 'Heading 5', icon: 'heading5' },
  { tag: 'h6', label: 'Heading 6', icon: 'heading6' }
] as const;

const FORMAT_BUTTONS = [
  { format: 'bold', label: 'Bold', icon: 'bold' },
  { format: 'italic', label: 'Italic', icon: 'italic' },
  { format: 'strikethrough', label: 'Strikethrough', icon: 'strikethrough' },
  { format: 'code', label: 'Code', icon: 'codeInline' },
  { format: 'subscript', label: 'Subscript', icon: 'subscript' },
  { format: 'superscript', label: 'Superscript', icon: 'superscript' }
] as const;

const NO_FORMATS: Record<Format, boolean> = {
  bold: false,
  italic: false,
  code: false,
  strikethrough: false,
  subscript: false,
  superscript: false
};

function ToolbarButton({
  active,
  label,
  onClick,
  children
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type='button'
      aria-label={label}
      aria-pressed={active}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'text-foreground/60 hover:bg-background hover:text-foreground flex h-7 w-7 items-center justify-center rounded-md transition-colors',
        active && 'bg-background text-foreground shadow-sm ring-1 ring-border'
      )}
    >
      {children}
    </button>
  );
}

/**
 * Bold, italic, strikethrough, code, sub/superscript; H2–H6, quote; lists; links (site paths or
 * https only); a divider; a table (a header row and plain cells).
 */
export function Toolbar() {
  const [editor] = useLexicalComposerContext();
  const [formats, setFormats] = useState(NO_FORMATS);
  const [inTable, setInTable] = useState(false);
  const [block, setBlock] = useState<Block>('paragraph');
  const [isLink, setIsLink] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkId = useId();

  const update = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;
    setFormats({
      bold: selection.hasFormat('bold'),
      italic: selection.hasFormat('italic'),
      code: selection.hasFormat('code'),
      strikethrough: selection.hasFormat('strikethrough'),
      subscript: selection.hasFormat('subscript'),
      superscript: selection.hasFormat('superscript')
    });
    let parent = selection.anchor.getNode().getParent();
    while (parent && !$isTableCellNode(parent)) parent = parent.getParent();
    setInTable(parent !== null);
    const anchor = selection.anchor.getNode();
    const element = anchor.getKey() === 'root' ? anchor : anchor.getTopLevelElementOrThrow();
    if ($isListNode(element)) {
      const list = $getNearestNodeOfType<ListNode>(anchor, ListNode);
      setBlock((list ?? element).getListType() === 'number' ? 'ol' : 'ul');
    } else if ($isHeadingNode(element)) {
      setBlock(element.getTag() as Block);
    } else if ($isQuoteNode(element)) {
      setBlock('quote');
    } else {
      setBlock('paragraph');
    }
    setIsLink($isLinkNode(anchor) || $isLinkNode(anchor.getParent()));
  }, []);

  useEffect(
    () => editor.registerUpdateListener(({ editorState }) => editorState.read(update)),
    [editor, update]
  );

  const format = (type: Format & TextFormatType) =>
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, type);

  const toggleBlock = (type: Heading | 'quote') => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      if (block === type) $setBlocksType(selection, () => $createParagraphNode());
      else if (type === 'quote') $setBlocksType(selection, () => $createQuoteNode());
      else $setBlocksType(selection, () => $createHeadingNode(type as HeadingTagType));
    });
  };

  const toggleList = (type: 'ul' | 'ol') => {
    if (block === type) editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    else
      editor.dispatchCommand(
        type === 'ul' ? INSERT_UNORDERED_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND,
        undefined
      );
  };

  const applyLink = () => {
    const parsed = hrefSchema.safeParse(url);
    if (!parsed.success)
      return setLinkError('Use a site path such as /services or a full https:// link.');
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, parsed.data);
    setLinkOpen(false);
    setUrl('');
    setLinkError(null);
  };

  return (
    <div className='border-border bg-muted/50 border-b px-1.5 py-1'>
      <div className='flex flex-wrap items-center gap-0.5' role='toolbar' aria-label='Formatting'>
        {FORMAT_BUTTONS.map((button) => {
          const Icon = Icons[button.icon];
          return (
            <ToolbarButton
              key={button.format}
              label={button.label}
              active={formats[button.format]}
              onClick={() => format(button.format)}
            >
              <Icon className='size-4' aria-hidden='true' />
            </ToolbarButton>
          );
        })}
        <span className='bg-border mx-1 h-5 w-px' aria-hidden='true' />
        {HEADING_BUTTONS.map((button) => {
          const Icon = Icons[button.icon];
          return (
            <ToolbarButton
              key={button.tag}
              label={button.label}
              active={block === button.tag}
              onClick={() => toggleBlock(button.tag)}
            >
              <Icon className='size-4' aria-hidden='true' />
            </ToolbarButton>
          );
        })}
        <ToolbarButton
          label='Quote'
          active={block === 'quote'}
          onClick={() => toggleBlock('quote')}
        >
          <Icons.quote className='size-4' aria-hidden='true' />
        </ToolbarButton>
        <span className='bg-border mx-1 h-5 w-px' aria-hidden='true' />
        <ToolbarButton label='Bullet list' active={block === 'ul'} onClick={() => toggleList('ul')}>
          <Icons.list className='size-4' aria-hidden='true' />
        </ToolbarButton>
        <ToolbarButton
          label='Numbered list'
          active={block === 'ol'}
          onClick={() => toggleList('ol')}
        >
          <Icons.listNumbers className='size-4' aria-hidden='true' />
        </ToolbarButton>
        <ToolbarButton
          label={isLink ? 'Remove link' : 'Link'}
          active={isLink || linkOpen}
          onClick={() => {
            if (isLink) editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
            else setLinkOpen((open) => !open);
          }}
        >
          <Icons.link className='size-4' aria-hidden='true' />
        </ToolbarButton>
        <span className='bg-border mx-1 h-5 w-px' aria-hidden='true' />
        <ToolbarButton
          label='Divider'
          onClick={() => editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined)}
        >
          <Icons.horizontalRule className='size-4' aria-hidden='true' />
        </ToolbarButton>
        <ToolbarButton
          label={inTable ? 'Tables cannot hold tables' : 'Insert a table (3 × 3, header row)'}
          onClick={() => {
            if (!inTable)
              editor.dispatchCommand(INSERT_TABLE_COMMAND, {
                rows: '3',
                columns: '3',
                includeHeaders: { rows: true, columns: false }
              });
          }}
        >
          <Icons.table className='size-4' aria-hidden='true' />
        </ToolbarButton>
      </div>
      {linkOpen && (
        <div className='mt-1.5 flex flex-wrap items-center gap-2'>
          <label htmlFor={linkId} className='sr-only'>
            Link address
          </label>
          <Input
            id={linkId}
            value={url}
            placeholder='/services or https://…'
            className='h-8 max-w-xs'
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <Button type='button' size='sm' onClick={applyLink}>
            Add link
          </Button>
          {linkError && (
            <span role='alert' className='text-destructive text-xs'>
              {linkError}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
