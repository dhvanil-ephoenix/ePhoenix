'use client';

import { useEffect, useRef } from 'react';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { isTyping } from '@/features/pages/visual';

export interface UndoRedoSteps {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}

/**
 * Undo and Redo buttons for a builder, with ⌘Z and ⇧⌘Z (or Ctrl+Y). A text field keeps its own
 * undo: the keys only step the builder when the focus is not in one.
 */
export function UndoRedo({ steps }: { steps: UndoRedoSteps }) {
  const latest = useRef(steps);
  useEffect(() => {
    latest.current = steps;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      const redo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
      if (key !== 'z' && !redo) return;
      event.preventDefault();
      if (redo) latest.current.redo();
      else latest.current.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <span className='flex'>
      <Button
        type='button'
        variant='ghost'
        size='icon-sm'
        disabled={!steps.canUndo}
        aria-label='Undo'
        title='Undo (⌘Z)'
        onClick={steps.undo}
      >
        <Icons.undo aria-hidden='true' />
      </Button>
      <Button
        type='button'
        variant='ghost'
        size='icon-sm'
        disabled={!steps.canRedo}
        aria-label='Redo'
        title='Redo (⇧⌘Z)'
        onClick={steps.redo}
      >
        <Icons.redo aria-hidden='true' />
      </Button>
    </span>
  );
}
