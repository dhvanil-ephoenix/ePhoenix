import { describe, expect, it } from 'vitest';
import {
  approveSchema,
  authorizationIdSchema,
  renameAgentSchema,
  updateCapabilitiesSchema
} from './schema';

const GRANT = '70000000-0000-4000-8000-000000000001';

describe('agent schemas', () => {
  it('accepts an authorization id and rejects junk', () => {
    expect(authorizationIdSchema.safeParse('a1B2-c3_d4').success).toBe(true);
    expect(authorizationIdSchema.safeParse('').success).toBe(false);
    expect(authorizationIdSchema.safeParse('../evil').success).toBe(false);
    expect(authorizationIdSchema.safeParse(['a', 'b']).success).toBe(false);
    expect(authorizationIdSchema.safeParse('x'.repeat(201)).success).toBe(false);
  });

  it('normalises the permissions and trims the name on approve', () => {
    expect(
      approveSchema.parse({
        authorizationId: 'abc',
        name: '  Claude Code  ',
        capabilities: ['settings']
      })
    ).toEqual({ authorizationId: 'abc', name: 'Claude Code', capabilities: ['draft', 'settings'] });
    expect(
      approveSchema.safeParse({ authorizationId: 'abc', name: 'Claude', capabilities: ['admin'] })
        .success
    ).toBe(false);
  });

  it('needs a name of 1 to 200 characters', () => {
    expect(approveSchema.safeParse({ authorizationId: 'abc', capabilities: [] }).success).toBe(
      false
    );
    expect(
      approveSchema.safeParse({ authorizationId: 'abc', name: '   ', capabilities: [] }).success
    ).toBe(false);
    expect(renameAgentSchema.safeParse({ grantId: GRANT, name: 'x'.repeat(201) }).success).toBe(
      false
    );
    expect(renameAgentSchema.safeParse({ grantId: GRANT, name: 'Cursor (work)' }).success).toBe(
      true
    );
    expect(renameAgentSchema.safeParse({ grantId: 'x', name: 'Cursor' }).success).toBe(false);
  });

  it('needs a grant uuid to change permissions', () => {
    expect(updateCapabilitiesSchema.safeParse({ grantId: GRANT, capabilities: [] }).success).toBe(
      true
    );
    expect(updateCapabilitiesSchema.safeParse({ grantId: 'x', capabilities: [] }).success).toBe(
      false
    );
  });
});
