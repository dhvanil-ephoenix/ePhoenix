import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { renderableSections } from '@/components/blocks/sections';
import { CaseFacts, DetailPage, type RelatedGroup } from '@/components/catalog/detail';
import { industryRow, serviceRow } from '@/components/catalog/views';
import { relationsOfCaseStudy } from '@/lib/catalog/logic';
import { loadCaseStudy, loadIndustries, loadServices, loadSlugs } from '@/lib/catalog/loaders';
import {
  caseStudyCrumbs,
  caseStudyJsonLd,
  caseStudyMetadata,
  pageTrail
} from '@/lib/catalog/pages';
import { caseStudyPath, staticSlugParams } from '@/lib/catalog/paths';
import { loadMedia } from '@/lib/media';
import { uiText } from '@/lib/ui-text';

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return staticSlugParams(await loadSlugs('case_study'));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const caseStudy = await loadCaseStudy((await params).slug);
  return caseStudy ? caseStudyMetadata(caseStudy) : {};
}

/** /case-studies/<slug>: hero, facts strip, sections, then the services and industry it relates to. */
export default async function CaseStudyPage({ params }: Props) {
  const caseStudy = await loadCaseStudy((await params).slug);
  if (!caseStudy) notFound();

  const [services, industries, cover] = await Promise.all([
    loadServices(),
    loadIndustries(),
    loadMedia(caseStudy.cover_media_id)
  ]);
  const relations = relationsOfCaseStudy(caseStudy, services, industries);
  const trail = pageTrail(caseStudyCrumbs(caseStudy));

  const related: RelatedGroup[] = [
    {
      key: 'services',
      heading: uiText.catalog.relatedServices,
      items: relations.services.map(serviceRow)
    },
    {
      key: 'industry',
      heading: uiText.catalog.relatedIndustry,
      items: relations.industries.map((industry) => industryRow(industry))
    }
  ];

  return (
    <DetailPage
      path={caseStudyPath(caseStudy.slug)}
      title={caseStudy.title}
      trail={trail}
      jsonLd={caseStudyJsonLd(caseStudy, trail, cover)}
      sections={renderableSections(caseStudy.sections)}
      afterHero={<CaseFacts facts={caseStudy.facts} clientName={caseStudy.client_name} />}
      related={related}
    />
  );
}
