import type {
  Author,
  CaseStudy,
  Industry,
  Post,
  Service,
  ServiceCategory,
  ServiceWithCategory,
  Tag
} from '@/lib/catalog/types';
import { doc, paragraph, text } from './fixtures';

const seo = { title: null, description: null, og_image_media_id: null, noindex: false };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const cat = {
  ai: {
    id: id(101),
    slug: 'ai-generative',
    name: 'AI & Generative',
    description: 'AI work.',
    sort: 2
  } as ServiceCategory,
  cloud: {
    id: id(102),
    slug: 'cloud-devops',
    name: 'Cloud & DevOps',
    description: null,
    sort: 1
  } as ServiceCategory,
  empty: {
    id: id(103),
    slug: 'empty',
    name: 'Empty',
    description: null,
    sort: 3
  } as ServiceCategory
};

export const industry = {
  health: {
    id: id(301),
    slug: 'healthcare',
    name: 'Healthcare',
    summary: 'Health.',
    icon_media_id: id(905),
    seo,
    sections: [],
    sort: 1,
    updated_at: '2026-11-01T00:00:00Z'
  } as Industry,
  finance: {
    id: id(302),
    slug: 'finance-banking',
    name: 'Finance',
    summary: 'Money.',
    icon_media_id: null,
    seo,
    sections: [],
    sort: 2,
    updated_at: '2026-11-01T00:00:00Z'
  } as Industry
};

export const service = {
  agents: {
    id: id(201),
    slug: 'autonomous-ai-agents',
    category_id: cat.ai.id,
    title: 'Autonomous AI Agents',
    summary: 'Agents.',
    seo,
    sections: [],
    industry_ids: [industry.finance.id, industry.health.id],
    sort: 2,
    updated_at: '2026-11-02T00:00:00Z'
  } as Service,
  genai: {
    id: id(202),
    slug: 'generative-ai-development',
    category_id: cat.ai.id,
    title: 'Generative AI',
    summary: 'GenAI.',
    seo,
    sections: [],
    industry_ids: [],
    sort: 1,
    updated_at: '2026-11-02T00:00:00Z'
  } as Service,
  aws: {
    id: id(203),
    slug: 'aws-engineering',
    category_id: cat.cloud.id,
    title: 'AWS Engineering',
    summary: 'AWS.',
    seo,
    sections: [],
    industry_ids: [industry.health.id],
    sort: 1,
    updated_at: '2026-11-02T00:00:00Z'
  } as Service
};

export const agentsWithCategory: ServiceWithCategory = { ...service.agents, category: cat.ai };

export const caseStudy: CaseStudy = {
  id: id(401),
  slug: 'mdlink-healthcare',
  title: 'MDLink',
  client_name: 'MDLink',
  summary: 'Telemedicine.',
  cover_media_id: id(901),
  video_media_id: null,
  video_url: null,
  facts: {
    duration: '6 months',
    industry: 'Healthcare',
    services: null,
    technologies: ['React', 'Node']
  },
  sections: [],
  service_ids: [service.aws.id, service.agents.id],
  industry_ids: [industry.health.id],
  published_at: '2026-05-01T00:00:00Z',
  seo,
  updated_at: '2026-06-01T00:00:00Z'
};

export const tags: Tag[] = [
  { id: id(601), slug: 'ai', name: 'AI' },
  { id: id(602), slug: 'agents', name: 'Agents' }
];

export const author: Author = {
  id: id(701),
  slug: 'ana-example',
  name: 'Ana Example',
  bio: null,
  avatar_media_id: null,
  same_as: ['https://www.linkedin.com/in/ana']
};

export const post: Post = {
  id: id(501),
  slug: 'agentic-ai-vs-traditional-automation',
  title: 'Agentic AI vs traditional automation',
  excerpt: 'What changes.',
  cover_media_id: id(902),
  author_id: author.id,
  body: doc(paragraph(text('Five words in this body.'))) as never,
  tag_ids: [tags[1]!.id, tags[0]!.id],
  service_ids: [service.agents.id],
  industry_ids: [],
  published_at: '2026-10-01T00:00:00Z',
  seo,
  updated_at: '2026-10-05T00:00:00Z',
  reading_minutes: 6
};
