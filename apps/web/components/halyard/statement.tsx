import type { CSSProperties, ReactNode } from 'react';
import type { StatementBlock } from '@ephoenix/content';
import { ButtonLink } from './art';

export interface StatementPart {
  text: string;
  /** The highlighted words. */
  accent: boolean;
}

/** The statement around its highlighted words (their first appearance); all plain without them. */
export function splitHighlight(text: string, highlight: string | null): StatementPart[] {
  const at = highlight ? text.indexOf(highlight) : -1;
  if (!highlight || at < 0) return [{ text, accent: false }];
  return [
    { text: text.slice(0, at), accent: false },
    { text: highlight, accent: true },
    { text: text.slice(at + highlight.length), accent: false }
  ].filter((part) => part.text);
}

/** A word of the statement and its place in the sentence (null: the space between two words). */
export type StatementToken = { word: string; index: number } | null;

/** The statement's parts, each split into numbered words, and how many words there are. */
export function statementWords(text: string, highlight: string | null) {
  let count = 0;
  const parts = splitHighlight(text, highlight).map((part) => ({
    accent: part.accent,
    tokens: part.text
      .split(/(\s+)/)
      .filter(Boolean)
      .map((piece): StatementToken =>
        /^\s+$/.test(piece) ? null : { word: piece, index: count++ }
      )
  }));
  return { parts, count };
}

/**
 * statement → one sentence set very large in the display serif, the highlighted words in the logo
 * blue with a rule drawn under them, and the source and a link under it. Each word is its own
 * span numbered in --w: under data-8b-live the words go from dim to full one after another as the
 * sentence scrolls up the screen (a scroll-driven animation; statement.css). The server sends the
 * whole sentence at full strength, so it reads the same without motion.
 */
export function Statement({ data }: { data: StatementBlock }) {
  const { parts, count } = statementWords(data.statement, data.highlight);
  const words = (tokens: readonly StatementToken[]): ReactNode[] =>
    tokens.map((token, i) =>
      token ? (
        <span key={i} className='statement__word' style={{ '--w': token.index } as CSSProperties}>
          {token.word}
        </span>
      ) : (
        ' '
      )
    );
  return (
    <section className='hx-statement' data-8b-section='statement'>
      <div className='statement__inner'>
        {data.eyebrow ? <p className='m-text-4 statement__eyebrow'>{data.eyebrow}</p> : null}
        <p className='statement__text' style={{ '--n': count } as CSSProperties}>
          {parts.map((part, i) =>
            part.accent ? (
              <mark key={i} className='statement__mark'>
                {words(part.tokens)}
              </mark>
            ) : (
              <span key={i}>{words(part.tokens)}</span>
            )
          )}
        </p>
        {data.source || data.link ? (
          <div className='statement__foot'>
            {data.source ? <p className='m-text-6 statement__source'>{data.source}</p> : null}
            {data.link ? (
              <ButtonLink href={data.link.href} variant='outline'>
                {data.link.label}
              </ButtonLink>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
