import { Badge } from '@/components/ui/badge';
import type { CheckItem } from '../checklist';

const VARIANT = { pass: 'default', warn: 'outline', fail: 'destructive' } as const;
const WORD = { pass: 'Pass', warn: 'Check', fail: 'Fix' } as const;

export function ScoreBadge({ score }: { score: number }) {
  return (
    <Badge
      variant={score >= 80 ? 'default' : score >= 50 ? 'outline' : 'destructive'}
      className='tabular-nums'
    >
      {score}
    </Badge>
  );
}

export function ChecklistView({ items }: { items: CheckItem[] }) {
  return (
    <ul className='grid gap-2'>
      {items.map((i) => (
        <li key={i.id} className='flex items-start gap-3 rounded-md border p-3 text-sm'>
          <Badge variant={VARIANT[i.status]} className='mt-0.5 w-12 justify-center'>
            {WORD[i.status]}
          </Badge>
          <div>
            <p className='font-medium'>{i.label}</p>
            <p className='text-muted-foreground'>{i.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
