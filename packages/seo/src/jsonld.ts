import type {
  Article,
  BlogPosting,
  BreadcrumbList,
  ContactPoint,
  FAQPage,
  Graph,
  ImageObject,
  ItemList,
  Person,
  PostalAddress,
  ProfessionalService,
  Thing,
  Question,
  Service,
  WebPage,
  WebSite
} from 'schema-dts';
import type { BreadcrumbItem } from './breadcrumbs';
import type { SeoAddress, SeoImage, SeoOrganization } from './types';
import { absoluteAssetUrl } from './url';

/**
 * Stable @id values. Every node links to others by these ids, so pages, the site-wide nodes
 * from the root layout and later node types (Service, Article, FAQPage, ItemList) form one graph.
 */
export const schemaId = {
  organization: (siteUrl: string) => `${siteUrl}#organization`,
  logo: (siteUrl: string) => `${siteUrl}#logo`,
  website: (siteUrl: string) => `${siteUrl}#website`,
  webpage: (pageUrl: string) => `${pageUrl}#webpage`,
  breadcrumb: (pageUrl: string) => `${pageUrl}#breadcrumb`,
  primaryImage: (pageUrl: string) => `${pageUrl}#primaryimage`,
  faq: (pageUrl: string) => `${pageUrl}#faq`,
  service: (pageUrl: string) => `${pageUrl}#service`,
  article: (pageUrl: string) => `${pageUrl}#article`,
  itemList: (pageUrl: string, key: string) => `${pageUrl}#list-${key}`,
  person: (siteUrl: string, slug: string) => `${siteUrl}#person-${slug}`
} as const;

const ref = (id: string) => ({ '@id': id });

function clean<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)
    )
  ) as T;
}

function imageObject(siteUrl: string, image: SeoImage, id?: string): ImageObject {
  const url = absoluteAssetUrl(siteUrl, image.url);
  return clean({
    '@type': 'ImageObject',
    ...(id ? { '@id': id } : {}),
    url,
    contentUrl: url,
    width: image.width ?? undefined,
    height: image.height ?? undefined,
    caption: image.alt ?? undefined
  }) as ImageObject;
}

function postalAddress(address: SeoAddress): PostalAddress | undefined {
  const node = clean({
    '@type': 'PostalAddress',
    streetAddress: address.streetAddress ?? undefined,
    addressLocality: address.addressLocality ?? undefined,
    addressRegion: address.addressRegion ?? undefined,
    postalCode: address.postalCode ?? undefined,
    addressCountry: address.addressCountry ?? undefined
  });
  return Object.keys(node).length > 1 ? (node as PostalAddress) : undefined;
}

/** The organisation as a ProfessionalService (a LocalBusiness subtype that suits a services firm). */
export function organizationNode(org: SeoOrganization): ProfessionalService {
  const contactPoints: ContactPoint[] = [];
  const telephone = org.telephones[0];
  if (org.emails.sales || telephone) {
    contactPoints.push(
      clean({
        '@type': 'ContactPoint',
        contactType: 'sales',
        email: org.emails.sales ?? undefined,
        telephone: telephone ?? undefined
      }) as ContactPoint
    );
  }
  if (org.emails.careers) {
    contactPoints.push({
      '@type': 'ContactPoint',
      contactType: 'human resources',
      email: org.emails.careers
    });
  }

  return clean({
    '@type': 'ProfessionalService',
    '@id': schemaId.organization(org.siteUrl),
    name: org.name,
    url: org.siteUrl,
    description: org.description ?? undefined,
    logo: org.logo ? imageObject(org.siteUrl, org.logo, schemaId.logo(org.siteUrl)) : undefined,
    image: org.image
      ? imageObject(org.siteUrl, org.image)
      : org.logo
        ? ref(schemaId.logo(org.siteUrl))
        : undefined,
    address: org.address ? postalAddress(org.address) : undefined,
    telephone: telephone ?? undefined,
    email: org.emails.sales ?? undefined,
    contactPoint: contactPoints,
    sameAs: org.sameAs
  }) as ProfessionalService;
}

export interface WebSiteNodeInput {
  siteUrl: string;
  name: string;
  description?: string | null;
  language: string;
}

export function websiteNode(input: WebSiteNodeInput): WebSite {
  return clean({
    '@type': 'WebSite',
    '@id': schemaId.website(input.siteUrl),
    url: input.siteUrl,
    name: input.name,
    description: input.description ?? undefined,
    inLanguage: input.language,
    publisher: ref(schemaId.organization(input.siteUrl))
  }) as WebSite;
}

export interface WebPageNodeInput {
  siteUrl: string;
  /** Absolute canonical URL of the page. */
  url: string;
  name: string;
  description?: string | null;
  language: string;
  image?: SeoImage | null;
  /** Set when the page has a BreadcrumbList node. */
  hasBreadcrumb?: boolean;
  /** schema.org type for specialised pages, for example 'AboutPage' or 'ContactPage'. */
  type?: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage' | 'FAQPage';
  datePublished?: string | null;
  dateModified?: string | null;
  /** Questions when the page itself is an FAQPage (see faqQuestions). */
  mainEntity?: readonly Question[];
}

export function webPageNode(input: WebPageNodeInput): WebPage {
  return clean({
    '@type': input.type ?? 'WebPage',
    '@id': schemaId.webpage(input.url),
    url: input.url,
    name: input.name,
    description: input.description ?? undefined,
    inLanguage: input.language,
    isPartOf: ref(schemaId.website(input.siteUrl)),
    about: ref(schemaId.organization(input.siteUrl)),
    primaryImageOfPage: input.image
      ? imageObject(input.siteUrl, input.image, schemaId.primaryImage(input.url))
      : undefined,
    breadcrumb: input.hasBreadcrumb ? ref(schemaId.breadcrumb(input.url)) : undefined,
    datePublished: input.datePublished ?? undefined,
    dateModified: input.dateModified ?? undefined,
    mainEntity: input.mainEntity ? [...input.mainEntity] : undefined
  }) as WebPage;
}

export interface FaqEntry {
  question: string;
  /** Plain text of the answer (rich text flattened). */
  answer: string;
}

/**
 * schema.org Questions for FAQ entries actually shown on the page. Blank entries and repeated
 * questions are dropped, so the markup always matches the visible content.
 */
export function faqQuestions(entries: readonly FaqEntry[]): Question[] {
  const seen = new Set<string>();
  const questions: Question[] = [];
  for (const entry of entries) {
    const name = entry.question.trim();
    const text = entry.answer.trim();
    const key = name.toLowerCase();
    if (!name || !text || seen.has(key)) continue;
    seen.add(key);
    questions.push({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } });
  }
  return questions;
}

/**
 * A separate FAQPage node for a page that has an FAQ section but is mainly about something else.
 * When the page is mainly FAQs, pass the questions to webPageNode({ type: 'FAQPage', mainEntity })
 * instead. Returns null when there are no questions.
 */
export function faqPageNode(
  pageUrl: string,
  siteUrl: string,
  entries: readonly FaqEntry[]
): FAQPage | null {
  const mainEntity = faqQuestions(entries);
  if (!mainEntity.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': schemaId.faq(pageUrl),
    url: pageUrl,
    isPartOf: ref(schemaId.webpage(pageUrl)),
    publisher: ref(schemaId.organization(siteUrl)),
    mainEntity
  } as FAQPage;
}

/** BreadcrumbList from the shared trail; the current page item carries no link of its own. */
export function breadcrumbNode(pageUrl: string, trail: readonly BreadcrumbItem[]): BreadcrumbList {
  return {
    '@type': 'BreadcrumbList',
    '@id': schemaId.breadcrumb(pageUrl),
    itemListElement: trail.map((item) =>
      item.current
        ? { '@type': 'ListItem', position: item.position, name: item.name }
        : { '@type': 'ListItem', position: item.position, name: item.name, item: item.url }
    )
  };
}

/** One JSON-LD document: a @graph of nodes. Falsy entries are skipped. */
export function jsonLdGraph(nodes: ReadonlyArray<Thing | null | undefined | false>): Graph {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes.filter((node): node is Thing => Boolean(node))
  };
}

export interface ServiceNodeInput {
  siteUrl: string;
  /** Absolute canonical URL of the service page. */
  url: string;
  name: string;
  description?: string | null;
  /** The service category's name. */
  serviceType?: string | null;
  /** Place names or ISO country codes; omitted when empty. */
  areaServed?: readonly string[];
  image?: SeoImage | null;
}

/** A Service offered by the organisation (no offers: the site lists no prices). */
export function serviceNode(input: ServiceNodeInput): Service {
  return clean({
    '@type': 'Service',
    '@id': schemaId.service(input.url),
    url: input.url,
    name: input.name,
    description: input.description ?? undefined,
    serviceType: input.serviceType ?? undefined,
    provider: ref(schemaId.organization(input.siteUrl)),
    areaServed: input.areaServed?.length ? [...input.areaServed] : undefined,
    image: input.image ? imageObject(input.siteUrl, input.image) : undefined,
    mainEntityOfPage: ref(schemaId.webpage(input.url))
  }) as Service;
}

export interface AuthorInput {
  name: string;
  slug: string;
  /** Profile URL (for example the first same_as link). */
  url?: string | null;
  sameAs?: readonly string[];
}

function personNode(siteUrl: string, author: AuthorInput): Person {
  return clean({
    '@type': 'Person',
    '@id': schemaId.person(siteUrl, author.slug),
    name: author.name,
    url: author.url ?? undefined,
    sameAs: author.sameAs?.length ? [...author.sameAs] : undefined
  }) as Person;
}

export interface ArticleNodeInput {
  siteUrl: string;
  url: string;
  headline: string;
  description?: string | null;
  image?: SeoImage | null;
  datePublished?: string | null;
  dateModified?: string | null;
  /** A person, or null for "written by the organisation". */
  author?: AuthorInput | null;
  /** Keywords such as the post's tags. */
  keywords?: readonly string[];
  /** Words in the article body. */
  wordCount?: number | null;
  type?: 'Article' | 'BlogPosting';
}

/**
 * Article (case studies) or BlogPosting (blog posts). The publisher is always the organisation;
 * the author is a Person when the content names one, otherwise the organisation itself.
 */
export function articleNode(input: ArticleNodeInput): Article | BlogPosting {
  return clean({
    '@type': input.type ?? 'Article',
    '@id': schemaId.article(input.url),
    url: input.url,
    headline: input.headline.slice(0, 110),
    description: input.description ?? undefined,
    image: input.image ? imageObject(input.siteUrl, input.image) : undefined,
    datePublished: input.datePublished ?? undefined,
    dateModified: input.dateModified ?? input.datePublished ?? undefined,
    author: input.author
      ? personNode(input.siteUrl, input.author)
      : ref(schemaId.organization(input.siteUrl)),
    publisher: ref(schemaId.organization(input.siteUrl)),
    mainEntityOfPage: ref(schemaId.webpage(input.url)),
    isPartOf: ref(schemaId.website(input.siteUrl)),
    keywords: input.keywords?.length ? input.keywords.join(', ') : undefined,
    wordCount: input.wordCount ?? undefined
  }) as Article | BlogPosting;
}

export interface ItemListEntry {
  name: string;
  /** Absolute URL of the listed page. */
  url: string;
}

/** An ItemList of links for a listing grid (positions start at 1). Null when empty. */
export function itemListNode(
  pageUrl: string,
  key: string,
  entries: readonly ItemListEntry[]
): ItemList | null {
  if (!entries.length) return null;
  return {
    '@type': 'ItemList',
    '@id': schemaId.itemList(pageUrl, key),
    numberOfItems: entries.length,
    itemListElement: entries.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      url: entry.url
    }))
  };
}

const UNSAFE = /[<>&\u2028\u2029]/g;
const ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029'
};

/**
 * JSON for a <script type="application/ld+json"> element. Escapes <, >, & and the line and
 * paragraph separators, so content can never close the script element or break the parser.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(UNSAFE, (char) => ESCAPES[char] ?? char);
}
