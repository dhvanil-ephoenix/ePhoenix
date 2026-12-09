'use client';

import { useId, useMemo, useState } from 'react';
import { IconTile, type TileColor } from '@/components/app/icon-tile';
import { Icons, type Icon } from '@/components/icons';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

/** One choice in the picker. */
export interface PickerItem {
  id: string;
  label: string;
  description: string;
  icon: Icon;
  color: TileColor;
  /** The heading it is listed under. */
  group?: string;
}

/** A tab of choices ("Blocks", "Templates"). */
export interface PickerTab {
  id: string;
  label: string;
  items: PickerItem[];
  /** Shown when the tab has nothing at all. */
  empty?: string;
}

function matches(item: PickerItem, query: string) {
  const q = query.trim().toLowerCase();
  return !q || `${item.label} ${item.description} ${item.group ?? ''}`.toLowerCase().includes(q);
}

/** The tiles of one tab, grouped under their headings (one column when `narrow`). */
function Grid({
  items,
  onPick,
  narrow
}: {
  items: PickerItem[];
  onPick: (id: string) => void;
  narrow: boolean;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, PickerItem[]>();
    for (const item of items) {
      const key = item.group ?? '';
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map];
  }, [items]);
  return (
    <div className='grid gap-5'>
      {groups.map(([group, list]) => (
        <section key={group || 'all'} className='grid gap-2'>
          {group ? <h3 className='text-muted-foreground text-xs font-medium'>{group}</h3> : null}
          <ul className={cn('grid gap-2', !narrow && 'sm:grid-cols-2 lg:grid-cols-3')}>
            {list.map((item) => {
              const ItemIcon = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type='button'
                    onClick={() => onPick(item.id)}
                    className={cn(
                      'group bg-card flex h-full w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                      'hover:border-foreground/20 hover:bg-accent/50 focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none'
                    )}
                  >
                    <IconTile color={item.color} icon={<ItemIcon className='size-4' />} />
                    <span className='grid min-w-0 gap-0.5'>
                      <span className='text-sm font-medium'>{item.label}</span>
                      <span className='text-muted-foreground line-clamp-2 text-xs'>
                        {item.description}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * The picker's contents: a search box over tabs of tiles. In the "Add a component" dialog, and
 * (narrow, one column) in the visual editor's Add panel.
 */
export function PickerBody({
  tabs,
  onPick,
  narrow = false,
  autoFocus = false
}: {
  tabs: PickerTab[];
  /** The tab and item picked. */
  onPick: (tab: string, id: string) => void;
  narrow?: boolean;
  autoFocus?: boolean;
}) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(tabs[0]?.id ?? '');
  const pick = (tabId: string, id: string) => {
    setQuery('');
    onPick(tabId, id);
  };

  const body = (current: PickerTab) => {
    const items = current.items.filter((item) => matches(item, query));
    if (!current.items.length)
      return <p className='text-muted-foreground py-8 text-center text-sm'>{current.empty}</p>;
    if (!items.length)
      return (
        <p className='text-muted-foreground py-8 text-center text-sm'>
          Nothing matches “{query.trim()}”.
        </p>
      );
    return <Grid items={items} narrow={narrow} onPick={(id) => pick(current.id, id)} />;
  };

  return (
    <>
      <div className='relative'>
        <Icons.search
          aria-hidden='true'
          className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2'
        />
        <Input
          id={searchId}
          type='search'
          aria-label='Search components'
          placeholder='Search…'
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens to search
          autoFocus={autoFocus}
          className='pl-8'
        />
      </div>
      {tabs.length > 1 ? (
        <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
          <TabsList variant='line'>
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((t) => (
            <TabsContent key={t.id} value={t.id} className='pt-3'>
              {body(t)}
            </TabsContent>
          ))}
        </Tabs>
      ) : tabs[0] ? (
        body(tabs[0])
      ) : null}
    </>
  );
}

/**
 * "Add a component": a dialog of tiles (icon, name, what it is for) grouped by kind, with a
 * search box and, when given, more tabs (section templates). Picking one closes it.
 */
export function ComponentPicker({
  open,
  onOpenChange,
  title,
  tabs,
  onPick
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  tabs: PickerTab[];
  /** The tab and item picked. */
  onPick: (tab: string, id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='grid max-h-[85svh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className='-mx-1 grid min-h-0 content-start gap-4 overflow-y-auto px-1 pb-1'>
          <PickerBody
            tabs={tabs}
            autoFocus
            onPick={(tab, id) => {
              onOpenChange(false);
              onPick(tab, id);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
