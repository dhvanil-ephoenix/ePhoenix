import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { renderableSections } from '@/components/blocks/sections';
import { DetailPage, type RelatedGroup } from '@/components/catalog/detail';
import { serviceRow } from '@/components/catalog/views';
import { servicesOfIndustry } from '@/lib/catalog/logic';
import { loadCaseStudies, loadIndustry, loadServices, loadSlugs } from '@/lib/catalog/loaders';
import { industryCrumbs, industryJsonLd, industryMetadata, pageTrail } from '@/lib/catalog/pages';
import { industryPath, staticSlugParams } from '@/lib/catalog/paths';
import { uiText } from '@/lib/ui-text';

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return staticSlugParams(await loadSlugs('industry'));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const industry = await loadIndustry((await params).slug);
  return industry ? industryMetadata(industry) : {};
}

/** /industries/<slug>: the industry's sections, then its services and case studies. */
export default async function IndustryPage({ params }: Props) {
  const industry = await loadIndustry((await params).slug);
  if (!industry) notFound();

  const [services, caseStudies] = await Promise.all([
    loadServices(),
    loadCaseStudies({ industryId: industry.id, limit: 6 })
  ]);
  const trail = pageTrail(industryCrumbs(industry));

  const related: RelatedGroup[] = [
    {
      key: 'services',
      heading: uiText.catalog.relatedServices,
      items: servicesOfIndustry(industry, services).map(serviceRow)
    },
    {
      key: 'case-studies',
      heading: uiText.catalog.relatedCaseStudies,
      caseStudies
    }
  ];

  return (
    <DetailPage
      path={industryPath(industry.slug)}
      title={industry.name}
      trail={trail}
      jsonLd={industryJsonLd(industry, trail)}
      sections={renderableSections(industry.sections)}
      related={related}
    />
  );
}
