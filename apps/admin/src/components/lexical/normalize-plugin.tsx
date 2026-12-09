'use client';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';
import { registerNormalize } from '@/lib/lexical/normalize';

/** Rewrites content the site can't render (see lib/lexical/normalize.ts). */
export function NormalizePlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => registerNormalize(editor), [editor]);
  return null;
}
