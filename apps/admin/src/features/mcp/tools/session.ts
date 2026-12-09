import 'server-only';
import { z } from 'zod';
import { CAPABILITIES, CAPABILITY_INFO } from '@/features/agents/permissions';
import { defineTool, type McpTool } from '../tool';

/** Who the agent is acting as, and what it may do. */
export const whoami = defineTool({
  name: 'whoami',
  title: 'Who am I',
  description:
    'Shows which admin this agent acts for and which permissions it has (draft, publish, delete, leads, settings). ' +
    'Call it first to know what you may do; a refused action names the missing permission.',
  input: z.object({}),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run(_input, agent) {
    const permissions = CAPABILITIES.map((cap) => ({
      permission: cap,
      allowed: cap === 'draft' || agent.capabilities.includes(cap),
      means: CAPABILITY_INFO[cap].ability
    }));
    const allowed = permissions.filter((p) => p.allowed).map((p) => p.permission);
    return {
      summary: `Acting for ${agent.email ?? 'an admin'} as "${agent.clientName}"; allowed: ${allowed.join(', ')}.`,
      data: { email: agent.email, agent: agent.clientName, clientId: agent.clientId, permissions }
    };
  }
});

export const sessionTools: McpTool[] = [whoami];
