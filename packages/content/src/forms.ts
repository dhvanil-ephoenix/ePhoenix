import type { FieldDef } from './fields';

/** Admin form for one NavLink. */
export const navLinkFields: FieldDef[] = [
  { name: 'label', label: 'Label', type: 'text', required: true, max: 60, half: true },
  { name: 'href', label: 'Link', type: 'href', required: true, half: true, placeholder: '/contact' }
];

/** Admin form for the header (globals.header_nav). */
export const headerNavFields: FieldDef[] = [
  {
    name: 'items',
    label: 'Menu items',
    type: 'list',
    itemLabel: 'Item',
    maxItems: 8,
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true, max: 40, half: true },
      {
        name: 'href',
        label: 'Link',
        type: 'href',
        half: true,
        description: 'Leave empty for an item that only opens its menu.'
      },
      {
        name: 'groups',
        label: 'Menu groups',
        type: 'list',
        itemLabel: 'Group',
        maxItems: 8,
        description:
          'Groups turn the item into a mega-menu. An item that links to /services or /industries ' +
          'lists the published services (by category) or industries by itself: groups typed for it ' +
          'are not shown.',
        fields: [
          { name: 'title', label: 'Title', type: 'text', required: true, max: 60, half: true },
          { name: 'href', label: 'Title link', type: 'href', half: true },
          {
            name: 'links',
            label: 'Links',
            type: 'list',
            itemLabel: 'Link',
            maxItems: 20,
            fields: navLinkFields
          }
        ]
      }
    ]
  },
  {
    name: 'cta',
    label: 'Call-to-action button',
    type: 'group',
    nullable: true,
    fields: navLinkFields
  }
];

/** Admin form for the footer (globals.footer). */
export const footerFields: FieldDef[] = [
  { name: 'tagline', label: 'Tagline', type: 'textarea', max: 200 },
  {
    name: 'columns',
    label: 'Link columns',
    type: 'list',
    itemLabel: 'Column',
    maxItems: 5,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 60 },
      {
        name: 'links',
        label: 'Links',
        type: 'list',
        itemLabel: 'Link',
        maxItems: 20,
        fields: navLinkFields
      }
    ]
  },
  {
    name: 'legal',
    label: 'Legal links',
    type: 'list',
    itemLabel: 'Link',
    maxItems: 10,
    fields: navLinkFields
  },
  {
    name: 'showContact',
    label: 'Show contact details',
    type: 'toggle',
    half: true,
    default: true,
    description: 'Phones, emails and address from Settings.'
  },
  {
    name: 'showSocials',
    label: 'Show social links',
    type: 'toggle',
    half: true,
    default: true,
    description: 'From Settings → Social links.'
  },
  {
    name: 'copyright',
    label: 'Copyright line',
    type: 'text',
    required: true,
    max: 120,
    placeholder: '© {year} {name}. All rights reserved.',
    description: '{year} becomes the current year and {name} the site name.'
  }
];
