import { beforeEach, describe, expect, it, vi } from 'vitest';

const draft = { isEnabled: false };
vi.mock('next/headers', () => ({ draftMode: async () => draft }));

class NotFound extends Error {}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new NotFound();
  }
}));

const loadTemplateSections = vi.fn<(ids: readonly string[]) => Promise<Map<string, unknown>>>();
vi.mock('@/lib/section-templates', () => ({
  loadTemplateSections: (ids: readonly string[]) => loadTemplateSections(ids)
}));
vi.mock('@/components/blocks/page-sections', () => ({ PageSections: () => null }));

const { default: TemplatePreviewPage } = await import('./page');

const ID = '00000000-0000-4000-8000-000000000001';
const render = () => TemplatePreviewPage({ params: Promise.resolve({ id: ID }) });

describe('/preview/template/[id]', () => {
  beforeEach(() => {
    loadTemplateSections.mockReset();
    loadTemplateSections.mockResolvedValue(new Map([[ID, { id: 's1', type: 'custom' }]]));
  });

  it('is a 404 outside draft mode, without loading the template', async () => {
    draft.isEnabled = false;
    await expect(render()).rejects.toBeInstanceOf(NotFound);
    expect(loadTemplateSections).not.toHaveBeenCalled();
  });

  it('is a 404 in draft mode when the template does not exist', async () => {
    draft.isEnabled = true;
    loadTemplateSections.mockResolvedValue(new Map());
    await expect(render()).rejects.toBeInstanceOf(NotFound);
  });

  it('renders the template in draft mode', async () => {
    draft.isEnabled = true;
    await expect(render()).resolves.toBeTruthy();
    expect(loadTemplateSections).toHaveBeenCalledWith([ID]);
  });
});
