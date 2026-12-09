import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import { verifyToken } from '@/features/mcp/context';
import { INSTRUCTIONS, registerAll } from '@/features/mcp/server';

/*
 * The MCP endpoint (Streamable HTTP, stateless, so it runs on serverless functions). Every
 * request needs an agent's OAuth access token; without one the answer is a 401 whose
 * WWW-Authenticate header points at /.well-known/oauth-protected-resource, where AI clients find
 * the authorization server (Supabase Auth) and start the sign-in.
 */

export const maxDuration = 60;

const handler = createMcpHandler(registerAll, {
  serverInfo: { name: 'website-admin', version: '1.0.0' },
  instructions: INSTRUCTIONS
});

const authed = withMcpAuth(handler, verifyToken, { required: true });

export { authed as GET, authed as POST, authed as DELETE };
