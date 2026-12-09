import { z } from 'zod';
import { hrefSchema } from './href';

const label = (max: number, name = 'Label') =>
  z
    .string()
    .trim()
    .min(1, `${name} is required`)
    .max(max, `${name} must be ${max} characters or fewer`);

/** One link: a label and where it goes. */
export const navLinkSchema = z.object({
  label: label(60),
  href: hrefSchema
});
export type NavLink = z.infer<typeof navLinkSchema>;

/** A titled column of links inside a mega-menu item. */
export const navGroupSchema = z.object({
  title: label(60, 'Title'),
  href: hrefSchema.optional(),
  links: z.array(navLinkSchema).max(20, 'A group holds at most 20 links')
});
export type NavGroup = z.infer<typeof navGroupSchema>;

/** A top-level header item: a plain link, a mega-menu (groups), or both. */
export const navItemSchema = z.object({
  label: label(40),
  href: hrefSchema.optional(),
  groups: z.array(navGroupSchema).max(8, 'An item holds at most 8 groups').optional()
});
export type NavItem = z.infer<typeof navItemSchema>;

/** The header: up to 8 items and an optional call-to-action button. */
export const headerNavSchema = z.object({
  items: z.array(navItemSchema).max(8, 'The header holds at most 8 items'),
  cta: navLinkSchema.nullable()
});
export type HeaderNav = z.infer<typeof headerNavSchema>;

/** A titled footer column. */
export const footerColumnSchema = z.object({
  title: label(60, 'Title'),
  links: z.array(navLinkSchema).max(20, 'A column holds at most 20 links')
});
export type FooterColumn = z.infer<typeof footerColumnSchema>;

/** The footer. `copyright` may contain {year} and {name}. */
export const footerSchema = z.object({
  tagline: z.string().trim().max(200, 'Tagline must be 200 characters or fewer').nullable(),
  columns: z.array(footerColumnSchema).max(5, 'The footer holds at most 5 columns'),
  legal: z.array(navLinkSchema).max(10, 'At most 10 legal links'),
  showContact: z.boolean(),
  showSocials: z.boolean(),
  copyright: z.string().trim().max(120, 'Copyright must be 120 characters or fewer')
});
export type Footer = z.infer<typeof footerSchema>;

/** Site-wide content blocks, stored in public.globals under these keys. */
export const globalSchemas = {
  header_nav: headerNavSchema,
  footer: footerSchema
} as const;

export type GlobalKey = keyof typeof globalSchemas;
export type GlobalValue<K extends GlobalKey> = z.infer<(typeof globalSchemas)[K]>;

export const GLOBAL_KEYS = Object.keys(globalSchemas) as GlobalKey[];

export const isGlobalKey = (value: string): value is GlobalKey =>
  Object.hasOwn(globalSchemas, value);

/** Fills {year} and {name} in a footer copyright line. */
export function formatCopyright(template: string, name: string, now = new Date()): string {
  return template.replaceAll('{year}', String(now.getFullYear())).replaceAll('{name}', name);
}
