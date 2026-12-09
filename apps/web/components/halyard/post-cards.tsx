import type { ReactNode } from 'react';
import type { MediaImage } from '@/lib/media';
import { itemTagOf, type HeadingChoice } from '@/lib/heading';
import { SmartLink } from '../smart-link';
import { Arrow, ButtonLink, Shard } from './art';
import { HxHead } from './head';

export interface PostCard {
  key: string;
  href: string;
  title: string;
  excerpt: string | null;
  cover: MediaImage | null;
  tags: readonly string[];
  /** The date and reading time, as the small line under the excerpt. */
  meta: ReactNode;
  author: { name: string; photo: MediaImage | null } | null;
}

/**
 * collection_grid, cards layout (posts): the latest articles two by two on plates, each with its
 * cover in its own colours, its tags, the title as the link (the whole plate answers to it), a
 * short excerpt and a byline with the author's face, the date and the reading time; a link to
 * every article under the grid.
 */
export function PostCards({
  headingId,
  heading,
  choice,
  intro,
  posts,
  all
}: {
  headingId: string;
  heading: string | null;
  choice?: HeadingChoice | null;
  intro?: string | null;
  posts: readonly PostCard[];
  /** Where every article is, with its label; null on that page itself. */
  all: { href: string; label: string } | null;
}) {
  if (!posts.length) return null;
  const Title = itemTagOf(choice);
  return (
    <section
      className='hx-postcards'
      data-8b-section='posts'
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      <ul className='postcards__grid' data-8b-items=':scope > li'>
        {posts.map((post) => (
          <li key={post.key} className='postcards__card'>
            {post.cover ? (
              <Shard
                image={post.cover}
                alt=''
                cut='none'
                colour
                sizes='(max-width: 760px) 92vw, 46vw'
                className='postcards__cover'
              />
            ) : null}
            <div className='postcards__body'>
              {post.tags.length ? (
                <ul className='postcards__tags'>
                  {post.tags.map((tag) => (
                    <li key={tag} className='m-text-4'>
                      {tag}
                    </li>
                  ))}
                </ul>
              ) : null}
              <Title className='m-text-5 postcards__title'>
                <SmartLink href={post.href} className='postcards__link'>
                  {post.title}
                  <Arrow className='postcards__glyph' />
                </SmartLink>
              </Title>
              {post.excerpt && post.excerpt.trim() !== post.title.trim() ? (
                <p className='m-text postcards__excerpt'>{post.excerpt}</p>
              ) : null}
              <p className='m-text-4 postcards__by'>
                {post.author?.photo ? (
                  <Shard
                    image={post.author.photo}
                    alt=''
                    cut='none'
                    sizes='40px'
                    className='postcards__face'
                  />
                ) : null}
                <span>
                  {post.author ? (
                    <span className='postcards__author'>{post.author.name}</span>
                  ) : null}
                  <span className='postcards__meta'>{post.meta}</span>
                </span>
              </p>
            </div>
          </li>
        ))}
      </ul>
      {all ? (
        <p className='postcards__all'>
          <ButtonLink href={all.href} variant='outline'>
            {all.label}
          </ButtonLink>
        </p>
      ) : null}
    </section>
  );
}
