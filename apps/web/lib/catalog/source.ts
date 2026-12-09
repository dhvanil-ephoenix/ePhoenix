import { createPublicClient } from '@ephoenix/db/public';
import * as queries from '@ephoenix/db/queries';
import type { CatalogSource } from './types';

/**
 * The catalogue source backed by @ephoenix/db (anonymous client, published rows only). Each method
 * is one query from the contract; `satisfies CatalogSource` checks the shapes at compile time.
 */
export function dbCatalogSource(): CatalogSource {
  const client = createPublicClient();
  return {
    listServiceCategories: () => queries.listServiceCategories(client),
    listServices: (options) => queries.listServices(client, options),
    getServiceBySlug: (slug) => queries.getServiceBySlug(client, slug),
    listIndustries: () => queries.listIndustries(client),
    getIndustryBySlug: (slug) => queries.getIndustryBySlug(client, slug),
    listCaseStudies: (options) => queries.listCaseStudies(client, options),
    getCaseStudyBySlug: (slug) => queries.getCaseStudyBySlug(client, slug),
    listPosts: (options) => queries.listPosts(client, options),
    getPostBySlug: (slug) => queries.getPostBySlug(client, slug),
    getAuthorById: (id) => queries.getAuthorById(client, id),
    listTags: () => queries.listTags(client),
    listSlugs: (kind) => queries.listSlugs(client, kind)
  } satisfies CatalogSource;
}
