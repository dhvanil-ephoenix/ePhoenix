import { z } from 'zod';
import { capabilitiesSchema } from './permissions';

/** Supabase's OAuth authorization id from /oauth/consent?authorization_id=… */
export const authorizationIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid authorization request.');

export const grantIdSchema = z.uuid('Invalid agent.');

/** What the admin calls an agent, so several agents of the same app can be told apart. */
export const agentNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the agent a name')
  .max(200, 'Use at most 200 characters');

export const approveSchema = z.object({
  authorizationId: authorizationIdSchema,
  name: agentNameSchema,
  capabilities: capabilitiesSchema
});
export type ApproveInput = z.input<typeof approveSchema>;

export const updateCapabilitiesSchema = z.object({
  grantId: grantIdSchema,
  capabilities: capabilitiesSchema
});
export type UpdateCapabilitiesInput = z.input<typeof updateCapabilitiesSchema>;

export const renameAgentSchema = z.object({ grantId: grantIdSchema, name: agentNameSchema });
export type RenameAgentInput = z.input<typeof renameAgentSchema>;

/** The form value of the permission checkboxes (draft is always included). */
export const capabilityFormSchema = z.object({ capabilities: capabilitiesSchema });

/** The consent form: the agent's name and its permissions. */
export const consentFormSchema = z.object({
  name: agentNameSchema,
  capabilities: capabilitiesSchema
});

/** The rename dialog's form. */
export const renameFormSchema = z.object({ name: agentNameSchema });
