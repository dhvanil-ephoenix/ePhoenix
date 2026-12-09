import { loadMedia, loadMediaMany } from '@/lib/media';
import { getPreviewToken } from '@/lib/preview';
import { resolveSharedSections } from '@/lib/section-templates';
import { toSiteData } from '@/lib/site-data';
import { originOf } from '@/lib/security-headers';
import { getSettings } from '@/lib/site-settings';
import { uiText } from '@/lib/ui-text';
import { CustomSection } from '../custom/custom-section';
import { EditBridge } from '../custom/edit-bridge';
import { brandWord } from '../halyard/brand';
import { ClientGrid, Clients } from '../halyard/clients';
import { Contact } from '../halyard/contact';
import { Engagement } from '../halyard/engagement';
import { Faq } from '../halyard/faq';
import { HeroPanels } from '../halyard/hero-panels';
import { IndexList } from '../halyard/index-list';
import { JumpNav } from '../halyard/jump-nav';
import { Notes } from '../halyard/notes';
import { AccordionSection, ComparisonSection, TabsSection } from '../halyard/panels';
import { Numbers } from '../halyard/numbers';
import { Offices } from '../halyard/offices';
import { PageHead } from '../halyard/page-head';
import { QuoteNote } from '../halyard/quote';
import { CtaBand, Report } from '../halyard/report';
import { Shifts, isShiftsLedger } from '../halyard/shifts';
import { Statement } from '../halyard/statement';
import { Steps } from '../halyard/steps';
import { Team } from '../halyard/team';
import { TechStack } from '../halyard/tech-stack';
import { Thesis } from '../halyard/thesis';
import { Voices } from '../halyard/voices';
import { CaseStudiesSection, CollectionGrid, type SearchParamsPromise } from './catalog-blocks';
import { Highlights, RichTextSection } from '../halyard/prose';
import { blockAttrs, designOfSection, sectionAnchors } from './design';
import { headingIdFor, sectionMediaIds, type PageSection } from './sections';
import { blockRegistry, layoutOf } from '@ephoenix/content';
import { isAside, sheetGroups, type SheetGroup } from './sheets';

/**
 * Renders validated page sections (see renderableSections), each as its Halyard scene (or, for a
 * block Halyard has no original for, a section built in its language), with one media query for
 * the whole page. The sections sit on square sheets on the grey ground, alternating two tones, so
 * it is clear where one ends and the next begins; sections that belong together share a sheet
 * (components/blocks/sheets.ts). The hero's first image is the LCP.
 */
export async function PageSections({
  sections: given,
  path,
  searchParams,
  firstIndex = 0,
  editable: editableOverride,
  withBridge = true,
  markSections = false
}: {
  sections: readonly PageSection[];
  /** Path of the page (listing grids use it for their ItemList). */
  path: string;
  /** The page's query, passed through unread (only the paginated blog listing reads it). */
  searchParams?: SearchParamsPromise;
  /** Index of the first section on the whole page (the hero is the LCP only at index 0). */
  firstIndex?: number;
  /**
   * Mark custom sections' parts for click-to-select. By default only in a draft preview; the live
   * preview (no draft mode) sets it.
   */
  editable?: boolean;
  /** Mount the admin bridge here (the live preview mounts its own, once, around every render). */
  withBridge?: boolean;
  /**
   * The live preview: every section in its design wrapper, marked with its id and its block's
   * name (data-edit-section, data-edit-label), so the admin's visual editor can pick, outline
   * and scroll to any section, headed or not. Public pages are left as they are.
   */
  markSections?: boolean;
}) {
  // Shared sections show their template's section from here on.
  const sections = await resolveSharedSections(given);
  const media = await loadMediaMany(sectionMediaIds(sections));
  // The contact details and the consultation cover's brand (the compact banners need neither).
  const needsSettings = sections.some(
    (section) =>
      section.type === 'lead_form' ||
      (section.type === 'cta_banner' && layoutOf('cta_banner', section.data) === 'poster')
  );
  const site = needsSettings ? toSiteData(await getSettings()) : null;
  const contact = site?.contact ?? null;
  const brand = site ? brandWord(site.name) : '';
  const logo = site?.logoMediaId ? await loadMedia(site.logoMediaId) : null;
  // In a draft preview, custom sections mark their parts for the admin's click-to-select.
  const hasCustom = sections.some((section) => section.type === 'custom');
  const editable = hasCustom && (editableOverride ?? (await getPreviewToken()) !== null);

  const anchors = sectionAnchors(sections);

  /** A sheet's sections, each "aside" call to action paired with the section before it. */
  const pairAsides = (indexes: readonly number[]): number[][] => {
    const out: number[][] = [];
    for (const index of indexes) {
      const last = out.at(-1);
      if (last && last.length === 1 && isAside(sections[index])) last.push(index);
      else out.push([index]);
    }
    return out;
  };

  /**
   * A section in its design wrapper (anchor, spacing, heading layout, layout), when it has one,
   * or (marking sections) always, with the section's mark.
   */
  const render = (section: PageSection, localIndex: number) => {
    const scene = renderScene(section, localIndex);
    if (!scene) return scene;
    const attrs = blockAttrs(section, anchors.get(section.id));
    const mark = markSections
      ? {
          'data-edit-section': section.id.toLowerCase(),
          'data-edit-label': blockRegistry[section.type]?.label ?? section.type
        }
      : null;
    return attrs || mark ? (
      <div key={section.id} className='hx-block' {...attrs} {...mark}>
        {scene}
      </div>
    ) : (
      scene
    );
  };

  const renderScene = (section: PageSection, localIndex: number) => {
    const index = firstIndex + localIndex;
    const headingId = headingIdFor(section, index);
    switch (section.type) {
      case 'hero':
        // Photo panels need the hero's own panel and two more; with fewer it shows as designed.
        if (layoutOf('hero', section.data) === 'panels' && section.data.slides.length >= 2) {
          return (
            <HeroPanels
              key={section.id}
              data={section.data}
              media={media}
              isFirst={index === 0}
              headingId={headingId}
            />
          );
        }
        return section.data.messages.length ? (
          <Thesis
            key={section.id}
            data={section.data}
            media={media}
            isFirst={index === 0}
            headingId={headingId}
          />
        ) : (
          <PageHead
            key={section.id}
            data={section.data}
            media={media}
            isFirst={index === 0}
            headingId={headingId}
          />
        );
      case 'logo_wall': {
        // As designed: the moving band on the home page, a still grid elsewhere.
        const chosen = designOfSection(section).layout;
        const layout = chosen ?? (path === '/' ? 'marquee' : 'grid');
        return layout === 'marquee' ? (
          <Clients key={section.id} data={section.data} headingId={headingId} />
        ) : (
          <ClientGrid
            key={section.id}
            data={section.data}
            headingId={headingId}
            captioned={layout === 'captioned'}
          />
        );
      }
      case 'stats':
        return <Numbers key={section.id} data={section.data} headingId={headingId} />;
      case 'highlights':
        return <Highlights key={section.id} data={section.data} headingId={headingId} />;
      case 'cards':
        return isShiftsLedger(section.data) ? (
          <Shifts key={section.id} data={section.data} headingId={headingId} />
        ) : (
          <IndexList key={section.id} data={section.data} headingId={headingId} media={media} />
        );
      case 'process':
        return <Steps key={section.id} data={section.data} headingId={headingId} />;
      case 'text_media':
        return <Notes key={section.id} data={section.data} headingId={headingId} media={media} />;
      case 'quote':
        return <QuoteNote key={section.id} data={section.data} />;
      case 'testimonials':
        return <Voices key={section.id} data={section.data} headingId={headingId} />;
      case 'faq':
        return <Faq key={section.id} data={section.data} headingId={headingId} />;
      case 'team':
        return <Team key={section.id} data={section.data} headingId={headingId} />;
      case 'cta_banner': {
        const layout = layoutOf('cta_banner', section.data);
        if (layout !== 'poster') {
          return (
            <CtaBand
              key={section.id}
              data={section.data}
              headingId={headingId}
              layout={layout}
              media={media}
            />
          );
        }
        return (
          <Report
            key={section.id}
            data={section.data}
            headingId={headingId}
            brand={brand}
            logo={logo}
          />
        );
      }
      case 'rich_text':
        return <RichTextSection key={section.id} data={section.data} />;
      case 'collection_grid':
        return (
          <CollectionGrid
            key={section.id}
            data={section.data}
            headingId={headingId}
            path={path}
            searchParams={searchParams}
          />
        );
      case 'case_studies':
        return <CaseStudiesSection key={section.id} data={section.data} headingId={headingId} />;
      case 'lead_form':
        return contact ? (
          <Contact key={section.id} data={section.data} headingId={headingId} contact={contact} />
        ) : null;
      case 'custom':
        return (
          <CustomSection
            key={section.id}
            data={section.data}
            media={media}
            headingId={headingId}
            sectionId={section.id}
            editable={editable}
          />
        );
      case 'tabs':
        return (
          <TabsSection key={section.id} data={section.data} headingId={headingId} media={media} />
        );
      case 'accordion':
        return (
          <AccordionSection
            key={section.id}
            data={section.data}
            headingId={headingId}
            media={media}
          />
        );
      case 'comparison':
        return <ComparisonSection key={section.id} data={section.data} headingId={headingId} />;
      case 'statement':
        return <Statement key={section.id} data={section.data} />;
      case 'engagement':
        return <Engagement key={section.id} data={section.data} headingId={headingId} />;
      case 'offices':
        return <Offices key={section.id} data={section.data} headingId={headingId} />;
      case 'tech_stack':
        return (
          <TechStack key={section.id} data={section.data} headingId={headingId} media={media} />
        );
      case 'jump_nav': {
        // The sections below it that have a jump-nav label, by their anchors.
        const links = sections.slice(localIndex + 1).flatMap((later) => {
          const anchor = anchors.get(later.id);
          const label = designOfSection(later).navLabel;
          return anchor && label ? [{ anchor, label }] : [];
        });
        const { cta } = section.data;
        return (
          <JumpNav
            key={section.id}
            label={section.data.label ?? uiText.onThisPage}
            links={links}
            layout={layoutOf('jump_nav', section.data)}
            cta={cta ? { label: cta.label, href: cta.href } : null}
          />
        );
      }
      default:
        return null;
    }
  };

  const renderGroup = (group: SheetGroup) => {
    if (group.kind === 'bare') {
      const section = sections[group.index];
      return section ? render(section, group.index) : null;
    }
    const first = sections[group.indexes[0] ?? 0];
    return (
      <div
        key={`sheet-${first?.id ?? group.indexes[0]}`}
        className='hx-sheet'
        data-tone={group.tone}
      >
        {pairAsides(group.indexes).map((indexes) => {
          const rendered = indexes.map((index) => {
            const section = sections[index];
            return section ? render(section, index) : null;
          });
          // A section and the call to action beside it, side by side.
          return indexes.length > 1 ? (
            <div key={`pair-${sections[indexes[0] ?? 0]?.id}`} className='hx-pair'>
              {rendered}
            </div>
          ) : (
            rendered[0]
          );
        })}
      </div>
    );
  };

  // A jump-nav rail holds the sections after it in a two-column layout: the rail, then the rest.
  const groups = sheetGroups(sections);
  const railAt = groups.findIndex((group) => {
    const section = group.kind === 'bare' ? sections[group.index] : undefined;
    return section?.type === 'jump_nav' && layoutOf('jump_nav', section.data) === 'rail';
  });
  const before = railAt < 0 ? groups : groups.slice(0, railAt);
  const rail = railAt < 0 ? null : groups[railAt];
  const after = railAt < 0 ? [] : groups.slice(railAt + 1);

  return (
    <>
      {editable && withBridge ? (
        <EditBridge adminOrigin={originOf(process.env.NEXT_PUBLIC_ADMIN_URL)} />
      ) : null}
      {before.map(renderGroup)}
      {rail ? (
        <div className='hx-railed'>
          <div className='railed__nav'>{renderGroup(rail)}</div>
          <div className='railed__main'>{after.map(renderGroup)}</div>
        </div>
      ) : null}
    </>
  );
}
