import { getPublicSupabaseEnv } from '@ephoenix/db/env';
import {
  getPublicOrigin,
  metadataCorsOptionsRequestHandler,
  protectedResourceHandler
} from 'mcp-handler';

/*
 * OAuth protected resource metadata (RFC 9728) for the MCP endpoint, at both
 * /.well-known/oauth-protected-resource and /.well-known/oauth-protected-resource/api/mcp (the
 * two places MCP clients look). It names the MCP endpoint as the resource and Supabase Auth as
 * the authorization server.
 */

export function GET(req: Request): Response {
  return protectedResourceHandler({
    authServerUrls: [`${getPublicSupabaseEnv().url.replace(/\/$/, '')}/auth/v1`],
    resourceUrl: `${getPublicOrigin(req)}/api/mcp`
  })(req);
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
