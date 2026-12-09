import { loadCaseStudy, loadIndustry, loadPost, loadService } from './catalog/loaders';
import { CATALOG_BASE, catalogTags } from './catalog/paths';
import { PAGES_TAG, loadPage, pageTag } from './pages';

/** What a generated social image shows, and the cache tags it depends on. */
export interface OgSubject {
  title: string;
  /** Small label above the title (the type of page), or null. */
  label: string | null;
  tags: string[];
}

const DETAIL = /^\/(services|industries|case-studies|blog)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/**
 * The subject of /og<path>: a catalogue detail page (service, industry, case study, post) or a CMS
 * page; null when nothing is published at that path. `fallbackTitle` is used for the home page
 * before one is published.
 */
export async function ogSubject(path: string, fallbackTitle: string): Promise<OgSubject | null> {
  const detail = DETAIL.exec(path);
  if (detail) {
    const [, base, slug = ''] = detail;
    switch (`/${base}`) {
      case CATALOG_BASE.service: {
        const service = await loadService(slug);
        return service
          ? {
              title: service.seo.title ?? service.title,
              label: service.category?.name ?? null,
              tags: [catalogTags.service(slug), catalogTags.services]
            }
          : null;
      }
      case CATALOG_BASE.industry: {
        const industry = await loadIndustry(slug);
        return industry
          ? {
              title: industry.seo.title ?? industry.name,
              label: null,
              tags: [catalogTags.industry(slug), catalogTags.industries]
            }
          : null;
      }
      case CATALOG_BASE.case_study: {
        const caseStudy = await loadCaseStudy(slug);
        return caseStudy
          ? {
              title: caseStudy.seo.title ?? caseStudy.title,
              label: caseStudy.client_name,
              tags: [catalogTags.caseStudy(slug), catalogTags.caseStudies]
            }
          : null;
      }
      default: {
        const post = await loadPost(slug);
        return post
          ? {
              title: post.seo.title ?? post.title,
              label: null,
              tags: [catalogTags.post(slug), catalogTags.posts]
            }
          : null;
      }
    }
  }
  const page = await loadPage(path);
  if (!page && path !== '/') return null;
  return {
    title: page ? (page.seo.title ?? page.title) : fallbackTitle,
    label: null,
    tags: [pageTag(path), PAGES_TAG]
  };
}
