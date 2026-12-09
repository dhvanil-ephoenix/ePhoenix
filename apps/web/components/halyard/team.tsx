import type { TeamBlock } from '@ephoenix/content';
import { loadTeam } from '@/lib/collections';
import { loadMediaMany } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { Arrow, Shard, shardCut } from './art';
import { SplitLines } from './split-lines';
import { initials } from './voices';
import { headingProps } from '@/lib/heading';
import { itemTagOf } from '@/lib/heading';

/** How many people sit on the team's one row (the four columns in styles/halyard/derived.css). */
const TEAM_ROW = 4;

/**
 * team → Halyard's voices track for the people: each person's photo as a torn red-duotone shard
 * (an initials plate without one), the name, the role, a bio line and their LinkedIn. It shares
 * the voices markup, so the same sideways scene runs it.
 */
export async function Team({ data, headingId }: { data: TeamBlock; headingId: string }) {
  const members = await loadTeam(data.memberIds);
  if (!members.length) return null;
  const media = await loadMediaMany(members.map((member) => member.photo_media_id));

  const ItemTitle = itemTagOf(data);
  return (
    <section className='hx-voices hx-team' data-8b-section='team' aria-labelledby={headingId}>
      <div className='voices__pin'>
        <div className='voices__head'>
          <SplitLines
            id={headingId}
            className='m-text-2'
            text={data.heading}
            {...headingProps(data, 'h2')}
          />
          {data.intro ? <p className='m-text voices__intro'>{data.intro}</p> : null}
        </div>
        <div className='voices__track'>
          {/* The thread runs through one row: with more people than fit on it, it is left out. */}
          {members.length <= TEAM_ROW ? <Arrow className='voices__thread' /> : null}
          <ul className='voices__list' data-8b-items=':scope > li'>
            {members.map((member, index) => {
              const photo = member.photo_media_id ? media[member.photo_media_id] : undefined;
              return (
                <li key={member.id} className='voices__card'>
                  {photo ? (
                    <Shard
                      image={photo}
                      alt={member.name}
                      cut={shardCut(index + 1)}
                      tint
                      sizes='(max-width: 960px) 74vw, 400px'
                      className='voices__photo'
                    />
                  ) : (
                    <div
                      className='m-shard voices__photo voices__plate'
                      data-cut={shardCut(index + 1)}
                      aria-hidden='true'
                    >
                      <span className='voices__initials'>{initials(member.name)}</span>
                      <span className='m-shard__tint' />
                    </div>
                  )}
                  <ItemTitle className='m-text-5 voices__name'>{member.name}</ItemTitle>
                  <p className='m-text-4 voices__role'>{member.role}</p>
                  {member.bio ? <p className='m-text voices__line'>{member.bio}</p> : null}
                  {member.linkedin ? (
                    <SmartLink href={member.linkedin} className='m-link m-text-4 team__link'>
                      {uiText.linkedinOf(member.name)}
                    </SmartLink>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
