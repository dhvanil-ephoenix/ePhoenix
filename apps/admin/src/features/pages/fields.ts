import type { FieldDef } from '@ephoenix/content/fields';

/** The page's own fields (the sections have their block forms). */
export const pageMetaFields: FieldDef[] = [
  { name: 'title', label: 'Page title', type: 'text', required: true, max: 120, half: true },
  {
    name: 'path',
    label: 'Path',
    type: 'text',
    required: true,
    max: 200,
    half: true,
    placeholder: '/about',
    description: 'Changing it later keeps the old address working with a redirect.'
  },
  {
    name: 'seo',
    label: 'Search and sharing',
    type: 'group',
    fields: [
      {
        name: 'title',
        label: 'Search title',
        type: 'text',
        max: 70,
        description: 'Leave empty to use the page title.'
      },
      { name: 'description', label: 'Search description', type: 'textarea', max: 300 },
      { name: 'og_image_media_id', label: 'Share image', type: 'media', half: true },
      {
        name: 'noindex',
        label: 'Hide from search engines',
        type: 'toggle',
        half: true,
        description: 'Adds noindex; the page still works for visitors.'
      }
    ]
  }
];
