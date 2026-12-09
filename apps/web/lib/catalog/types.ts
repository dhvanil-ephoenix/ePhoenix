import type { RichText, Section } from '@ephoenix/content';

/**
 * Row shapes of the Phase 3 catalogue, mirroring the @ephoenix/db query contract. When the
 * queries land, `source.ts` is type-checked against these, so any drift shows up at compile time.
 */

export interface EntitySeo {
  title: string | null;
  description: string | null;
  og_image_media_id: string | null;
  noindex: boolean;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sort: number;
}

export interface Service {
  id: string;
  slug: string;
  category_id: string;
  title: string;
  summary: string;
  seo: EntitySeo;
  sections: Section[];
  industry_ids: string[];
  sort: number;
  updated_at: string;
}

export interface ServiceWithCategory extends Service {
  category: ServiceCategory | null;
}

export interface Industry {
  id: string;
  slug: string;
  name: string;
  summary: string;
  /** A small square mark for the industries gallery. */
  icon_media_id: string | null;
  seo: EntitySeo;
  sections: Section[];
  sort: number;
  updated_at: string;
}

export interface CaseStudyFacts {
  duration: string | null;
  industry: string | null;
  services: string | null;
  technologies: string[];
}

export interface CaseStudy {
  id: string;
  slug: string;
  title: string;
  client_name: string | null;
  summary: string;
  cover_media_id: string | null;
  /** A short muted clip (a video in the media library) for the showcase card. */
  video_media_id: string | null;
  /** The full video: a YouTube or Vimeo link, opened in a popup. */
  video_url: string | null;
  facts: CaseStudyFacts;
  sections: Section[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: EntitySeo;
  updated_at: string;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_media_id: string | null;
  /** null: the organisation is the author. */
  author_id: string | null;
  body: RichText;
  tag_ids: string[];
  service_ids: string[];
  industry_ids: string[];
  published_at: string;
  seo: EntitySeo;
  updated_at: string;
  reading_minutes: number;
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
}

export interface Author {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  avatar_media_id: string | null;
  same_as: string[];
}

export type SlugKind = 'service' | 'industry' | 'case_study' | 'post';

export interface SlugRow {
  slug: string;
  updated_at: string;
  noindex: boolean;
}

export interface PostPage {
  items: Post[];
  total: number;
}

export interface ListPostsOptions {
  page: number;
  pageSize: number;
  tagSlug?: string;
  serviceId?: string;
  industryId?: string;
}

export interface ListCaseStudiesOptions {
  ids?: readonly string[];
  serviceId?: string;
  industryId?: string;
  limit?: number;
}

/** The read side the web needs, one method per query in the contract. */
export interface CatalogSource {
  listServiceCategories(): Promise<ServiceCategory[]>;
  listServices(options?: { categoryId?: string }): Promise<Service[]>;
  getServiceBySlug(slug: string): Promise<ServiceWithCategory | null>;
  listIndustries(): Promise<Industry[]>;
  getIndustryBySlug(slug: string): Promise<Industry | null>;
  listCaseStudies(options?: ListCaseStudiesOptions): Promise<CaseStudy[]>;
  getCaseStudyBySlug(slug: string): Promise<CaseStudy | null>;
  listPosts(options: ListPostsOptions): Promise<PostPage>;
  getPostBySlug(slug: string): Promise<Post | null>;
  getAuthorById(id: string): Promise<Author | null>;
  listTags(): Promise<Tag[]>;
  listSlugs(kind: SlugKind): Promise<SlugRow[]>;
}
