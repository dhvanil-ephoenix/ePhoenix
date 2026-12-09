/**
 * Fills a title template: %s is the page title, {name} the site name. A title that already names
 * the site is used as it is, as the website does (packages/seo applyTitleTemplate).
 */
export function applyTitleTemplate(template: string, title: string, siteName: string): string {
  const name = siteName.trim();
  if (name && title.toLowerCase().includes(name.toLowerCase())) return title.trim();
  return template.replaceAll('%s', title).replaceAll('{name}', siteName).trim();
}

export interface SerpCheck {
  title: string;
  url: string;
  description: string;
  warnings: string[];
}

/**
 * What a search result would show, with the usual length warnings
 * (Google cuts titles near 60 characters and descriptions near 160).
 */
export function serpPreview(input: {
  pageTitle: string;
  seoTitle: string | null;
  description: string | null;
  path: string;
  siteUrl: string;
  siteName: string;
  template: string;
  noindex: boolean;
}): SerpCheck {
  const raw = input.seoTitle?.trim() || input.pageTitle.trim();
  // A custom search title is used as written; the page title goes through the template.
  const title = input.seoTitle?.trim()
    ? raw
    : applyTitleTemplate(input.template, raw, input.siteName);
  const description = input.description?.trim() ?? '';
  const warnings: string[] = [];
  if (input.noindex) warnings.push('This page is hidden from search engines (noindex).');
  if (!raw) warnings.push('Add a page title.');
  if (title.length > 60)
    warnings.push(`The title is ${title.length} characters; search results cut it near 60.`);
  if (!description)
    warnings.push('Add a search description; otherwise search engines pick text themselves.');
  else if (description.length < 70)
    warnings.push(`The description is short (${description.length} characters); aim for 70–160.`);
  else if (description.length > 160)
    warnings.push(`The description is ${description.length} characters; results cut it near 160.`);
  const url = `${input.siteUrl.replace(/\/+$/, '')}${input.path === '/' ? '/' : input.path}`;
  return { title, url, description, warnings };
}
