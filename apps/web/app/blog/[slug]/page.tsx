import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticleView, type RelatedGroup } from '@/components/catalog/detail';
import { serviceRow } from '@/components/catalog/views';
import { pickInOrder, servicesOfPost } from '@/lib/catalog/logic';
import { loadAuthor, loadPost, loadServices, loadSlugs, loadTags } from '@/lib/catalog/loaders';
import { pageTrail, postCrumbs, postJsonLd, postMetadata } from '@/lib/catalog/pages';
import { staticSlugParams } from '@/lib/catalog/paths';
import { loadMedia } from '@/lib/media';
import { getSettings } from '@/lib/site-settings';
import { uiText } from '@/lib/ui-text';

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return staticSlugParams(await loadSlugs('post'));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await loadPost((await params).slug);
  return post ? postMetadata(post) : {};
}

/** /blog/<slug>: the article, then the services it relates to. */
export default async function PostPage({ params }: Props) {
  const post = await loadPost((await params).slug);
  if (!post) notFound();

  const [author, tags, services, cover, settings] = await Promise.all([
    loadAuthor(post.author_id),
    loadTags(),
    loadServices(),
    loadMedia(post.cover_media_id),
    getSettings()
  ]);
  const postTags = pickInOrder(tags, post.tag_ids);
  const trail = pageTrail(postCrumbs(post));

  const related: RelatedGroup[] = [
    {
      key: 'services',
      heading: uiText.catalog.relatedServices,
      items: servicesOfPost(post, services).map(serviceRow)
    }
  ];

  return (
    <ArticleView
      title={post.title}
      trail={trail}
      jsonLd={postJsonLd(
        post,
        trail,
        cover,
        author,
        postTags.map((tag) => tag.name)
      )}
      authorName={author?.name ?? settings.name}
      publishedAt={post.published_at}
      readingMinutes={post.reading_minutes}
      cover={cover}
      body={post.body}
      tags={postTags}
      related={related}
    />
  );
}
