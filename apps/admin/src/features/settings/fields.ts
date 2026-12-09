import type { FieldDef } from '@ephoenix/content/fields';

const SOCIAL_PLATFORMS = [
  'linkedin',
  'instagram',
  'facebook',
  'x',
  'youtube',
  'github',
  'behance',
  'dribbble',
  'clutch'
].map((value) => ({
  value,
  label: value === 'x' ? 'X' : value[0]!.toUpperCase() + value.slice(1)
}));

/** Settings form: identity, contact, socials, SEO defaults, images, theme. */
export const settingsFields: FieldDef[] = [
  { name: 'name', label: 'Site name', type: 'text', required: true, max: 120, half: true },
  { name: 'tagline', label: 'Tagline', type: 'text', max: 200, half: true },
  { name: 'description', label: 'Description', type: 'textarea', max: 500 },
  {
    name: 'contact',
    label: 'Contact',
    type: 'group',
    fields: [
      {
        name: 'phones',
        label: 'Phone numbers',
        type: 'tags',
        maxItems: 5,
        placeholder: 'Type a number and press Enter'
      },
      {
        name: 'emails',
        label: 'Emails',
        type: 'group',
        fields: [
          { name: 'sales', label: 'Sales / enquiries', type: 'text', format: 'email', half: true },
          { name: 'careers', label: 'Careers', type: 'text', format: 'email', half: true }
        ]
      },
      {
        name: 'address',
        label: 'Address',
        type: 'group',
        description: 'Shown in the footer and used for search engines (schema.org PostalAddress).',
        fields: [
          { name: 'street', label: 'Street', type: 'text', max: 200 },
          { name: 'locality', label: 'City', type: 'text', max: 100, half: true },
          { name: 'region', label: 'State / region', type: 'text', max: 100, half: true },
          { name: 'postal_code', label: 'Postal code', type: 'text', max: 20, half: true },
          {
            name: 'country',
            label: 'Country (ISO code)',
            type: 'text',
            max: 2,
            half: true,
            placeholder: 'IN',
            description: 'Two letters, e.g. IN, US, GB.'
          }
        ]
      }
    ]
  },
  {
    name: 'socials',
    label: 'Social links',
    type: 'list',
    itemLabel: 'Link',
    maxItems: 10,
    fields: [
      {
        name: 'platform',
        label: 'Platform',
        type: 'select',
        required: true,
        half: true,
        options: SOCIAL_PLATFORMS
      },
      {
        name: 'url',
        label: 'Profile URL',
        type: 'text',
        required: true,
        half: true,
        max: 500,
        placeholder: 'https://'
      }
    ]
  },
  {
    name: 'seo',
    label: 'Search defaults',
    type: 'group',
    fields: [
      {
        name: 'title_template',
        label: 'Title template',
        type: 'text',
        required: true,
        max: 80,
        half: true,
        description: '%s is the page title and {name} the site name, e.g. "%s | {name}".'
      },
      {
        name: 'twitter_handle',
        label: 'X / Twitter handle',
        type: 'text',
        max: 16,
        half: true,
        placeholder: '@handle'
      },
      {
        name: 'default_description',
        label: 'Default description',
        type: 'textarea',
        max: 300,
        description: 'Used when a page has no description of its own.'
      },
      {
        name: 'google_site_verification',
        label: 'Google Search Console token',
        type: 'text',
        max: 100,
        half: true,
        description: 'Only the content="…" value of the verification meta tag.'
      },
      {
        name: 'indexnow_key',
        label: 'IndexNow key',
        type: 'text',
        max: 32,
        half: true,
        description:
          '32 lower-case hex characters. Search engines are pinged on publish (production only).'
      },
      {
        name: 'llms_intro',
        label: 'llms.txt introduction',
        type: 'textarea',
        max: 2000,
        description: 'A short description of the business for AI assistants (/llms.txt).'
      }
    ]
  },
  {
    name: 'analytics',
    label: 'Analytics',
    type: 'group',
    fields: [
      {
        name: 'ga4_id',
        label: 'GA4 measurement id',
        type: 'text',
        max: 20,
        half: true,
        placeholder: 'G-XXXXXXXXXX'
      },
      {
        name: 'gtm_id',
        label: 'Tag Manager container id',
        type: 'text',
        max: 16,
        half: true,
        placeholder: 'GTM-XXXXXXX'
      }
    ]
  },
  {
    name: 'lead_recipient',
    label: 'Send new leads to',
    type: 'text',
    format: 'email',
    max: 254,
    description: 'Every form submission is emailed here. Empty uses the sales email above.'
  },
  { name: 'logo_media_id', label: 'Logo', type: 'media', half: true },
  {
    name: 'og_image_media_id',
    label: 'Default share image',
    type: 'media',
    half: true,
    description: 'Shown when a page is shared and has no image of its own (1200 × 630).'
  },
  {
    name: 'theme',
    label: 'Theme colours',
    type: 'group',
    fields: [
      { name: 'primary', label: 'Primary', type: 'color', required: true, half: true },
      { name: 'secondary', label: 'Secondary', type: 'color', required: true, half: true },
      { name: 'dark', label: 'Dark (text)', type: 'color', required: true, half: true },
      { name: 'tint', label: 'Tint (light sections)', type: 'color', required: true, half: true }
    ]
  }
];
