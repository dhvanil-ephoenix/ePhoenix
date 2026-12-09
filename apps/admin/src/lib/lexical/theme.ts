import type { EditorThemeClasses } from 'lexical';

/** Editor styling (the admin's own look, not the public site's). */
export const editorTheme: EditorThemeClasses = {
  paragraph: 'mb-3 last:mb-0',
  heading: {
    h2: 'mb-3 mt-6 text-xl font-semibold first:mt-0',
    h3: 'mb-2 mt-5 text-lg font-semibold first:mt-0',
    h4: 'mb-2 mt-4 text-base font-semibold first:mt-0',
    h5: 'mb-2 mt-4 text-sm font-semibold first:mt-0',
    h6: 'text-muted-foreground mb-2 mt-4 text-sm font-medium first:mt-0'
  },
  hr: 'border-border my-4 border-t',
  table: 'my-3 w-full border-collapse text-sm',
  tableRow: '',
  tableCell: 'border-border border px-2 py-1 align-top',
  tableCellHeader: 'bg-muted font-semibold',
  tableSelection: 'bg-primary/10',
  quote: 'border-border text-muted-foreground my-4 border-l-2 pl-4 italic',
  list: {
    ul: 'mb-3 list-disc pl-6',
    ol: 'mb-3 list-decimal pl-6',
    listitem: 'pl-1',
    nested: { listitem: 'list-none' }
  },
  link: 'text-primary underline underline-offset-4',
  text: {
    bold: 'font-semibold',
    italic: 'italic',
    code: 'bg-muted rounded px-1 font-mono text-[0.9em]',
    strikethrough: 'line-through',
    subscript: 'align-sub text-[0.75em]',
    superscript: 'align-super text-[0.75em]'
  }
};
