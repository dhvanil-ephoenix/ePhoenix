import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { renderableSections } from '@/components/blocks/sections';
import { DetailPage, type RelatedGroup } from '@/components/catalog/detail';
import { industryRow, postRow } from '@/components/catalog/views';
import { industriesOfService } from '@/lib/catalog/logic';
import {
  loadCaseStudies,
  loadIndustries,
  loadPosts,
  loadService,
  loadSlugs
} from '@/lib/catalog/loaders';
import { serviceCrumbs, serviceJsonLd, serviceMetadata, pageTrail } from '@/lib/catalog/pages';
import { servicePath, staticSlugParams } from '@/lib/catalog/paths';
import { uiText } from '@/lib/ui-text';

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return staticSlugParams(await loadSlugs('service'));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = await loadService((await params).slug);
  return service ? serviceMetadata(service) : {};
}

/** /services/<slug>: the service's sections, then its industries, case studies and posts. */
export default async function ServicePage({ params }: Props) {
  const service = await loadService((await params).slug);
  if (!service) notFound();

  const [industries, caseStudies, posts] = await Promise.all([
    loadIndustries(),
    loadCaseStudies({ serviceId: service.id, limit: 6 }),
    loadPosts({ serviceId: service.id, pageSize: 3 })
  ]);
  const trail = pageTrail(serviceCrumbs(service));

  const related: RelatedGroup[] = [
    {
      key: 'industries',
      heading: uiText.catalog.relatedIndustries,
      items: industriesOfService(service, industries).map((industry) => industryRow(industry))
    },
    {
      key: 'case-studies',
      heading: uiText.catalog.relatedCaseStudies,
      caseStudies
    },
    {
      key: 'posts',
      heading: uiText.catalog.relatedPosts,
      items: posts.items.map((post) => postRow(post))
    }
  ];

  return (
    <DetailPage
      path={servicePath(service.slug)}
      title={service.title}
      trail={trail}
      jsonLd={serviceJsonLd(service, trail)}
      sections={renderableSections(service.sections)}
      related={related}
    />
  );
}
