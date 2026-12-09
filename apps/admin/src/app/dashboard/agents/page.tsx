import { headers } from 'next/headers';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { AgentRowActions } from '@/features/agents/components/agent-row-actions';
import { CopyButton } from '@/features/agents/components/copy-button';
import {
  CAPABILITY_INFO,
  mcpUrl,
  normalizeCapabilities,
  originFromHeaders
} from '@/features/agents/permissions';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'AI agents' };

export default async function AgentsPage() {
  const { supabase, user, role } = await requireAdmin();
  const h = await headers();
  const origin = originFromHeaders(h.get('x-forwarded-proto'), h.get('host'));
  const url = origin ? mcpUrl(origin) : null;

  const { data: agents, error } = await supabase.rpc('list_agents');
  if (error) throw error;

  return (
    <PageContainer
      pageTitle='AI agents'
      pageDescription='AI apps that can work on the website as you. New agents can only save drafts until you allow more.'
    >
      <div className='grid gap-8'>
        <Card>
          <CardHeader>
            <CardTitle>Connect an agent</CardTitle>
            <CardDescription>
              Add this address as a remote MCP server in your AI app, then sign in here and choose
              what it may do.
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-4 text-sm'>
            {url ? (
              <div className='flex flex-wrap items-center gap-2'>
                <code className='bg-muted rounded px-2 py-1 font-mono break-all'>{url}</code>
                <CopyButton value={url} label='Copy address' />
              </div>
            ) : (
              <p className='text-destructive'>
                The admin&apos;s address could not be worked out from this request.
              </p>
            )}
            <ul className='text-muted-foreground grid gap-1.5'>
              <li>
                <span className='text-foreground font-medium'>claude.ai and the Claude app:</span>{' '}
                Settings → Connectors → Add custom connector, paste the address.
              </li>
              <li>
                <span className='text-foreground font-medium'>Claude Code:</span>{' '}
                <code className='font-mono'>
                  claude mcp add --transport http website {url ?? '<address>'}
                </code>
                , then run <code className='font-mono'>/mcp</code> to sign in.
              </li>
              <li>
                <span className='text-foreground font-medium'>ChatGPT:</span> Settings → Apps &amp;
                Connectors → Create (developer mode), paste the address, choose OAuth.
              </li>
              <li>
                <span className='text-foreground font-medium'>Cursor:</span> Settings → MCP → Add
                new MCP server, with <code className='font-mono'>{'{ "url": "…" }'}</code> set to
                the address.
              </li>
            </ul>
          </CardContent>
        </Card>

        <section aria-labelledby='agents-title'>
          <h2 id='agents-title' className='mb-3 text-base font-medium'>
            {role === 'owner' ? 'Connected agents (everyone)' : 'Your connected agents'}
          </h2>
          {agents.length === 0 ? (
            <p className='text-muted-foreground text-sm'>No agents connected yet.</p>
          ) : (
            <div className='rounded-md border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>Connected</TableHead>
                    <TableHead>Last used</TableHead>
                    <TableHead className='text-right'>Calls (24 h)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className='text-right'>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((agent) => {
                    const revoked = agent.revoked_at !== null;
                    const isOwn = agent.user_id === user.id;
                    return (
                      <TableRow key={agent.id}>
                        <TableCell className='font-medium break-words whitespace-normal'>
                          {agent.client_name}
                        </TableCell>
                        <TableCell className='break-all whitespace-normal'>
                          {agent.user_email}
                          {isOwn && <span className='text-muted-foreground'> (you)</span>}
                        </TableCell>
                        <TableCell>
                          <div className='flex flex-wrap gap-1'>
                            {normalizeCapabilities(agent.capabilities).map((cap) => (
                              <Badge key={cap} variant={cap === 'draft' ? 'secondary' : 'outline'}>
                                {CAPABILITY_INFO[cap].label}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className='whitespace-nowrap'>
                          {formatDateTime(agent.created_at)}
                        </TableCell>
                        <TableCell className='whitespace-nowrap'>
                          {agent.last_used_at ? formatDateTime(agent.last_used_at) : 'Never'}
                        </TableCell>
                        <TableCell className='text-right tabular-nums'>{agent.calls_24h}</TableCell>
                        <TableCell>
                          <Badge variant={revoked ? 'destructive' : 'default'}>
                            {revoked ? 'Revoked' : 'Active'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <AgentRowActions
                            grantId={agent.id}
                            name={agent.client_name}
                            capabilities={agent.capabilities}
                            revoked={revoked}
                            isOwn={isOwn}
                            canManage={isOwn || role === 'owner'}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
