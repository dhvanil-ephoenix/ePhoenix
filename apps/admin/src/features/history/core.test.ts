import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { ActionError } = await import('@/lib/action-result');
const core = await import('./core');

const ID = '11111111-1111-4111-8111-111111111111';
const CS = '22222222-2222-4222-8222-222222222222';
const MEDIA = '33333333-3333-4333-8333-333333333333';

type Result = { data: unknown; error: unknown };

/** A Supabase client double: rpc and media reads answer from queues, moves are recorded. */
function client() {
  const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>();
  const mediaRows: Result[] = [];
  const moves: { bucket: string; path: string; dest: unknown }[] = [];
  const moveError: { current: unknown } = { current: null };
  const fake = {
    rpc,
    from: () => ({
      select: () => ({ in: () => Promise.resolve(mediaRows.shift() ?? { data: [], error: null }) })
    }),
    storage: {
      from: (bucket: string) => ({
        move: (path: string, _to: string, options: { destinationBucket?: string }) => {
          moves.push({ bucket, path, dest: options.destinationBucket });
          return Promise.resolve({ data: {}, error: moveError.current });
        }
      })
    }
  };
  return {
    rpc,
    mediaRows,
    moves,
    moveError,
    supabase: fake as unknown as Parameters<typeof core.listVersions>[0]
  };
}

let c: ReturnType<typeof client>;
beforeEach(() => {
  c = client();
});

const ok = (data: unknown): Result => ({ data, error: null });

describe('listVersions', () => {
  it('maps the arguments and leaves out an unset page', async () => {
    c.rpc.mockResolvedValue(ok([{ id: ID, seq: 3 }]));
    const rows = await core.listVersions(c.supabase, { entityType: 'page', entityKey: ID });
    expect(rows).toEqual([{ id: ID, seq: 3 }]);
    expect(c.rpc).toHaveBeenCalledWith('list_versions', {
      p_entity_type: 'page',
      p_entity_key: ID,
      p_limit: 50
    });
  });

  it('pages back with p_before_seq and checks it', async () => {
    c.rpc.mockResolvedValue(ok([]));
    await core.listVersions(c.supabase, {
      entityType: 'global',
      entityKey: 'footer',
      limit: 10,
      beforeSeq: 7
    });
    expect(c.rpc).toHaveBeenCalledWith('list_versions', {
      p_entity_type: 'global',
      p_entity_key: 'footer',
      p_limit: 10,
      p_before_seq: 7
    });
    await expect(
      core.listVersions(c.supabase, { entityType: 'page', entityKey: ID, beforeSeq: 0 })
    ).rejects.toBeInstanceOf(ActionError);
    await expect(
      core.listVersions(c.supabase, { entityType: 'page', entityKey: ID, beforeSeq: 2 ** 31 })
    ).rejects.toThrow('That version does not exist.');
    await expect(
      core.listVersions(c.supabase, { entityType: 'page', entityKey: ID, limit: 500 })
    ).rejects.toBeInstanceOf(ActionError);
  });

  it('passes database errors through unchanged', async () => {
    const error = { code: '42501', message: 'forbidden' };
    c.rpc.mockResolvedValue({ data: null, error });
    await expect(core.listVersions(c.supabase, { entityType: 'page', entityKey: ID })).rejects.toBe(
      error
    );
  });
});

describe('getVersion', () => {
  it('refuses an id that is not a uuid without calling the database', async () => {
    await expect(core.getVersion(c.supabase, 'nope')).rejects.toBeInstanceOf(ActionError);
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('reads one version', async () => {
    c.rpc.mockResolvedValue(ok({ id: ID, payload: { title: 'A' } }));
    expect(await core.getVersion(c.supabase, ID)).toEqual({ id: ID, payload: { title: 'A' } });
    expect(c.rpc).toHaveBeenCalledWith('get_version', { p_id: ID });
  });
});

describe('restoreVersion', () => {
  it('restores content as a draft by default', async () => {
    c.rpc
      .mockResolvedValueOnce(ok({ id: ID, entity_type: 'page', entity_key: ID }))
      .mockResolvedValueOnce(ok('queue-id'));
    expect(await core.restoreVersion(c.supabase, { versionId: ID })).toBe('queue-id');
    expect(c.rpc).toHaveBeenLastCalledWith('restore_version', {
      p_revision_id: ID,
      p_mode: 'draft'
    });
    expect(c.moves).toEqual([]);
  });

  it('passes publish mode and a changeset', async () => {
    c.rpc
      .mockResolvedValueOnce(ok({ id: ID, entity_type: 'page', entity_key: ID }))
      .mockResolvedValueOnce(ok('queue-id'));
    await core.restoreVersion(c.supabase, { versionId: ID, mode: 'publish', changesetId: CS });
    expect(c.rpc).toHaveBeenLastCalledWith('restore_version', {
      p_revision_id: ID,
      p_mode: 'publish',
      p_changeset_id: CS
    });
  });

  it('refuses a mode other than draft or publish', async () => {
    await expect(
      core.restoreVersion(c.supabase, { versionId: ID, mode: 'live' as 'draft' })
    ).rejects.toThrow('Restore as "draft" or "publish".');
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('moves a restored image file back from the archive', async () => {
    c.rpc
      .mockResolvedValueOnce(ok({ id: ID, entity_type: 'media', entity_key: MEDIA }))
      .mockResolvedValueOnce(ok(MEDIA));
    c.mediaRows.push(
      ok([{ id: MEDIA, path: 'a/b.png', deleted_at: '2026-11-18T10:00:00Z' }]),
      ok([{ id: MEDIA, path: 'a/b.png', deleted_at: null }])
    );
    expect(await core.restoreVersion(c.supabase, { versionId: ID })).toBe(MEDIA);
    expect(c.moves).toEqual([{ bucket: 'media-archive', path: 'a/b.png', dest: 'media' }]);
  });

  it('says so when the file could not be moved back', async () => {
    c.rpc
      .mockResolvedValueOnce(ok({ id: ID, entity_type: 'media', entity_key: MEDIA }))
      .mockResolvedValueOnce(ok(MEDIA));
    c.mediaRows.push(
      ok([{ id: MEDIA, path: 'a/b.png', deleted_at: '2026-11-18T10:00:00Z' }]),
      ok([{ id: MEDIA, path: 'a/b.png', deleted_at: null }])
    );
    c.moveError.current = { message: 'Object not found' };
    await expect(core.restoreVersion(c.supabase, { versionId: ID })).rejects.toThrow(
      'could not be moved back (Object not found)'
    );
  });
});

describe('changesets', () => {
  it('lists with paging and checks the date', async () => {
    c.rpc.mockResolvedValue(ok([]));
    const at = '2026-11-18T10:00:00Z';
    await core.listChangesets(c.supabase, { before: { at, id: CS }, limit: 5 });
    expect(c.rpc).toHaveBeenCalledWith('list_changesets', {
      p_limit: 5,
      p_before: at,
      p_before_id: CS
    });
    await core.listRecentVersions(c.supabase, { before: { at, id: ID }, entityType: 'page' });
    expect(c.rpc).toHaveBeenLastCalledWith('list_recent_versions', {
      p_limit: 50,
      p_before: at,
      p_before_id: ID,
      p_entity_type: 'page'
    });
    await expect(
      core.listChangesets(c.supabase, { before: { at: 'yesterday', id: CS } })
    ).rejects.toBeInstanceOf(ActionError);
    await expect(
      core.listChangesets(c.supabase, { before: { at, id: 'nope' } })
    ).rejects.toBeInstanceOf(ActionError);
  });

  it('reverts in the given mode and archives images the revert deletes', async () => {
    c.rpc
      .mockResolvedValueOnce(
        ok({
          id: CS,
          items: [{ entity_type: 'media', entity_key: MEDIA }, { entity_type: 'page' }]
        })
      )
      .mockResolvedValueOnce(ok('new-cs'));
    c.mediaRows.push(
      ok([{ id: MEDIA, path: 'x.png', deleted_at: null }]),
      ok([{ id: MEDIA, path: 'x.png', deleted_at: '2026-11-18T10:00:00Z' }])
    );
    expect(await core.revertChangeset(c.supabase, { changesetId: CS, mode: 'publish' })).toBe(
      'new-cs'
    );
    expect(c.rpc).toHaveBeenLastCalledWith('revert_changeset', { p_id: CS, p_mode: 'publish' });
    expect(c.moves).toEqual([{ bucket: 'media', path: 'x.png', dest: 'media-archive' }]);
  });

  it('passes a conflict through with its message', async () => {
    const conflict = { code: 'P0409', message: 'These items changed after the changeset' };
    c.rpc.mockResolvedValueOnce(ok({ id: CS, items: [] })).mockResolvedValueOnce({
      data: null,
      error: conflict
    });
    await expect(core.revertChangeset(c.supabase, { changesetId: CS })).rejects.toBe(conflict);
  });

  it('refuses a bad revert mode', async () => {
    await expect(
      core.revertChangeset(c.supabase, { changesetId: CS, mode: 'x' as 'draft' })
    ).rejects.toThrow('Revert as "draft" or "publish".');
  });

  it('begins with a trimmed title and closes by id', async () => {
    c.rpc.mockResolvedValue(ok(CS));
    expect(await core.beginChangeset(c.supabase, '  Fix typos ')).toBe(CS);
    expect(c.rpc).toHaveBeenCalledWith('begin_changeset', { p_title: 'Fix typos' });
    await expect(core.beginChangeset(c.supabase, ' ')).rejects.toBeInstanceOf(ActionError);
    c.rpc.mockResolvedValue(ok(null));
    await core.closeChangeset(c.supabase, CS);
    expect(c.rpc).toHaveBeenLastCalledWith('close_changeset', { p_id: CS });
  });
});

describe('listDeleted', () => {
  it('filters by type only when given', async () => {
    c.rpc.mockResolvedValue(ok([]));
    await core.listDeleted(c.supabase);
    expect(c.rpc).toHaveBeenLastCalledWith('list_deleted', { p_limit: 100 });
    await core.listDeleted(c.supabase, { entityType: 'media', limit: 20 });
    expect(c.rpc).toHaveBeenLastCalledWith('list_deleted', {
      p_limit: 20,
      p_entity_type: 'media'
    });
  });
});

describe('mediaMoves', () => {
  it('moves only images whose deleted state changed', () => {
    const before = new Map([
      ['a', { path: 'a.png', deleted: false }],
      ['b', { path: 'b.png', deleted: true }],
      ['c', { path: 'c.png', deleted: false }]
    ]);
    const after = new Map([
      ['a', { path: 'a.png', deleted: true }],
      ['b', { path: 'b.png', deleted: false }],
      ['c', { path: 'c.png', deleted: false }]
    ]);
    expect(core.mediaMoves(before, after)).toEqual([
      { path: 'a.png', to: 'archive' },
      { path: 'b.png', to: 'library' }
    ]);
  });
});
