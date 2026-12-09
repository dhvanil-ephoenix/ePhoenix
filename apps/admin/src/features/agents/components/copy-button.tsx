'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Select the text and copy it yourself.');
    }
  };
  const Icon = copied ? Icons.check : Icons.copy;
  return (
    <Button type='button' variant='outline' size='sm' onClick={() => void copy()}>
      <Icon className='size-4' aria-hidden='true' />
      {copied ? 'Copied' : label}
    </Button>
  );
}
