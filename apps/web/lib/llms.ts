import { absoluteUrl } from '@ephoenix/seo';
import { groupServicesByCategory } from './catalog/logic';
import { caseStudyPath, industryPath, postPath, servicePath } from './catalog/paths';
import type { CaseStudy, Industry, Post, Service, ServiceCategory } from './catalog/types';
import { uiText } from './ui-text';

export interface LlmsInput {
  siteUrl: string;
  name: string;
  intro: string | null;
  categories: readonly ServiceCategory[];
  services: readonly Service[];
  industries: readonly Industry[];
  caseStudies: readonly CaseStudy[];
  posts: readonly Post[];
}

/** One line of text: newlines and Markdown link brackets removed so content cannot break the file. */
const line = (value: string) =>
  value
    .replace(/[\r\n]+/g, ' ')
    .replace(/[[\]]/g, '')
    .trim();

const item = (siteUrl: string, title: string, path: string, summary: string | null) =>
  `- [${line(title)}](${absoluteUrl(siteUrl, path)})${summary ? `: ${line(summary)}` : ''}`;

/**
 * /llms.txt (llmstxt.org): the site name, the intro from settings, then services by category,
 * industries, case studies and posts, each with its absolute URL and summary. Empty sections are
 * left out.
 */
export function renderLlmsTxt(input: LlmsInput): string {
  const out: string[] = [`# ${line(input.name)}`, ''];
  if (input.intro) out.push(`> ${line(input.intro)}`, '');

  const groups = groupServicesByCategory(input.categories, input.services);
  if (groups.length) {
    out.push(`## ${uiText.catalog.services}`, '');
    for (const { category, services } of groups) {
      out.push(`### ${line(category.name)}`, '');
      for (const service of services)
        out.push(item(input.siteUrl, service.title, servicePath(service.slug), service.summary));
      out.push('');
    }
  }
  const section = <T>(title: string, rows: readonly T[], map: (row: T) => string) => {
    if (!rows.length) return;
    out.push(`## ${title}`, '', ...rows.map(map), '');
  };
  section(uiText.catalog.industries, input.industries, (i) =>
    item(input.siteUrl, i.name, industryPath(i.slug), i.summary)
  );
  section(uiText.catalog.caseStudies, input.caseStudies, (c) =>
    item(input.siteUrl, c.title, caseStudyPath(c.slug), c.summary)
  );
  section(uiText.catalog.blog, input.posts, (p) =>
    item(input.siteUrl, p.title, postPath(p.slug), p.excerpt)
  );
  return `${out.join('\n').trimEnd()}\n`;
}
