import { industryPhotoId, servicePhotoId } from './catalog/views';
import { groupServicesByCategory } from '@/lib/catalog/logic';
import { loadIndustries, loadServiceCategories, loadServices } from '@/lib/catalog/loaders';
import { CATALOG_BASE, categoryAnchor, industryPath, servicePath } from '@/lib/catalog/paths';
import { getGlobalValue } from '@/lib/globals';
import { buildMegaMenus, withCatalogMenus, type GroupFacts, type PageFacts } from '@/lib/mega';
import { loadMedia, loadMediaMany } from '@/lib/media';
import { getSettings } from '@/lib/site-settings';
import { Header } from './header';

/**
 * Loads the header data (site name, logo, header_nav global) and the desktop mega menus' content,
 * then renders the client header. The Services and Industries menus (desktop and phone) list the
 * published services, by category, and the published industries, with their photos and summaries;
 * the links typed into header_nav for those two items are not used, so the menus never point at a
 * page that does not exist.
 */
export async function SiteHeader() {
  const [settings, typedNav, categories, services, industries] = await Promise.all([
    getSettings(),
    getGlobalValue('header_nav'),
    loadServiceCategories(),
    loadServices(),
    loadIndustries()
  ]);

  const pages = new Map<string, PageFacts>();
  for (const service of services) {
    pages.set(servicePath(service.slug), {
      text: service.summary,
      imageId: servicePhotoId(service)
    });
  }
  for (const industry of industries) {
    pages.set(industryPath(industry.slug), {
      text: industry.summary,
      imageId: industryPhotoId(industry)
    });
  }
  const byCategory = groupServicesByCategory(categories, services);
  const groups = new Map<string, GroupFacts>();
  for (const { category } of byCategory) {
    groups.set(category.name.trim().toLowerCase(), {
      href: categoryAnchor(category.slug),
      text: category.description
    });
  }
  const nav = withCatalogMenus(typedNav, {
    servicesPath: CATALOG_BASE.service,
    services: byCategory.map(({ category, services: inCategory }) => ({
      title: category.name,
      href: categoryAnchor(category.slug),
      links: inCategory.map((service) => ({
        label: service.title,
        href: servicePath(service.slug)
      }))
    })),
    industriesPath: CATALOG_BASE.industry,
    industries: [...industries]
      .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
      .map((industry) => ({ label: industry.name, href: industryPath(industry.slug) }))
  });

  const [logo, media] = await Promise.all([
    loadMedia(settings.logo_media_id),
    loadMediaMany([...pages.values()].map((facts) => facts.imageId))
  ]);
  const mega = buildMegaMenus({ nav, pages, groups, media });

  return <Header siteName={settings.name} logo={logo} nav={nav} mega={mega} />;
}
