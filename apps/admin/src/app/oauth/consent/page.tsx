import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { clientDisplayName, splitUrlHost } from '@/features/agents/permissions';
import { authorizationIdSchema } from '@/features/agents/schema';
import { requireAdmin } from '@/lib/auth';
import { adminTitle, getSiteName } from '@/lib/site-settings';
import { ConsentForm } from './consent-form';

export const metadata: Metadata = { title: 'Connect an AI agent' };

/** Supabase Auth's OAuth 2.1 server sends the admin here to approve or deny an AI agent. */
export default async function ConsentPage({
  searchParams
}: {
  searchParams: Promise<{ authorization_id?: string | string[] }>;
}) {
  const { supabase, user } = await requireAdmin();
  const { authorization_id: raw } = await searchParams;
  const siteName = await getSiteName();
  const id = authorizationIdSchema.safeParse(raw);

  const details = id.success ? await supabase.auth.oauth.getAuthorizationDetails(id.data) : null;
  // Already approved: Supabase hands back the redirect straight away.
  if (details?.data && 'redirect_url' in details.data) redirect(details.data.redirect_url);
  const request = details?.data && 'authorization_id' in details.data ? details.data : null;
  if (details?.error) console.error('OAuth authorization lookup failed', details.error);

  const redirectParts = request ? splitUrlHost(request.redirect_uri) : null;

  return (
    <main className='bg-muted/40 flex min-h-svh items-center justify-center p-4'>
      <Card className='w-full max-w-lg'>
        <CardHeader>
          <CardTitle className='text-xl'>
            {request ? `Connect ${request.client.name || 'an AI agent'}?` : 'Connect an AI agent'}
          </CardTitle>
          <CardDescription>
            {request
              ? `An AI agent wants to work on ${siteName ?? 'the website'}, acting as you.`
              : adminTitle(siteName)}
          </CardDescription>
        </CardHeader>
        <CardContent className='grid gap-6'>
          {!request ? (
            <Alert variant='destructive'>
              <Icons.alertCircle aria-hidden='true' />
              <AlertTitle>This request can&apos;t be used</AlertTitle>
              <AlertDescription>
                The link is invalid or has expired. Start connecting again from your AI app.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <dl className='grid gap-3 text-sm sm:grid-cols-[8rem_1fr]'>
                <dt className='text-muted-foreground'>Agent</dt>
                <dd className='font-medium break-words'>
                  {request.client.name || 'Unnamed agent'}
                </dd>
                <dt className='text-muted-foreground'>Sends you back to</dt>
                <dd className='break-all'>
                  {redirectParts ? (
                    <>
                      {redirectParts.before}
                      <strong className='font-semibold'>{redirectParts.host}</strong>
                      {redirectParts.after}
                    </>
                  ) : (
                    request.redirect_uri
                  )}
                </dd>
                <dt className='text-muted-foreground'>Signed in as</dt>
                <dd className='break-all'>{user.email}</dd>
              </dl>
              <ConsentForm
                authorizationId={request.authorization_id}
                defaultName={clientDisplayName(request.client)}
              />
              <p className='text-muted-foreground text-xs'>
                Only approve agents you started connecting yourself. You can change or revoke this
                any time under AI agents.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
