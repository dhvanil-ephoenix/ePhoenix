'use client';

import type { RichText } from '@ephoenix/content';
import { LexicalComposer, type InitialConfigType } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import type { EditorState } from 'lexical';
import { EDITOR_NODES } from '@/lib/lexical/nodes';
import { editorTheme } from '@/lib/lexical/theme';
import { NormalizePlugin } from './normalize-plugin';
import { Toolbar } from './toolbar';

function handleError(error: Error) {
  console.error('Rich text editor error', error);
}

/**
 * Rich text limited to what the site renders. Emits the serialized editor
 * state on every change; the form validates it with richTextSchema.
 */
export function RichTextEditor({
  value,
  onChange,
  labelledBy,
  invalid,
  placeholder = 'Start writing…'
}: {
  value: RichText | null;
  onChange: (value: RichText) => void;
  labelledBy?: string;
  invalid?: boolean;
  placeholder?: string;
}) {
  const initialConfig: InitialConfigType = {
    namespace: 'admin-rich-text',
    theme: editorTheme,
    nodes: EDITOR_NODES,
    onError: handleError,
    editorState: value ? JSON.stringify(value) : undefined
  };

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div
        className={
          'border-input bg-background focus-within:ring-ring/50 overflow-hidden rounded-lg border transition focus-within:ring-[3px]' +
          (invalid ? ' border-destructive' : '')
        }
      >
        <Toolbar />
        <div className='relative px-3 py-2'>
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                aria-labelledby={labelledBy}
                aria-invalid={invalid || undefined}
                aria-multiline='true'
                className='min-h-36 text-sm outline-none'
              />
            }
            placeholder={
              <div className='text-muted-foreground pointer-events-none absolute top-2 left-3 text-sm'>
                {placeholder}
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
          <HistoryPlugin />
          <ListPlugin />
          <LinkPlugin />
          <HorizontalRulePlugin />
          <TablePlugin
            hasCellMerge={false}
            hasCellBackgroundColor={false}
            hasNestedTables={false}
            hasHorizontalScroll
          />
          <NormalizePlugin />
          <OnChangePlugin
            ignoreSelectionChange
            onChange={(state: EditorState) => onChange(state.toJSON() as unknown as RichText)}
          />
        </div>
      </div>
    </LexicalComposer>
  );
}
