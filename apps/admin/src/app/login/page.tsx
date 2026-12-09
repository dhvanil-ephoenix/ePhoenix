import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoginForm } from '@/features/auth/components/login-form';
import { safeRedirectPath } from '@/lib/safe-path';
import { adminTitle, getSiteName } from '@/lib/site-settings';

export const metadata: Metadata = { title: 'Sign in' };

const NOTICES: Record<string, string> = {
  'not-admin': 'This account does not have access to the admin panel.',
  'link-expired': 'That link has expired or was already used. Ask an owner for a new invitation.'
};

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  // Only same-site paths, so the redirect can't be abused as an open redirect.
  const safeNext = safeRedirectPath(next, '/dashboard');
  const siteName = await getSiteName();

  return (
    <main className='bg-muted/40 flex min-h-svh items-center justify-center p-4'>
      <Card className='w-full max-w-sm'>
        <CardHeader>
          <CardTitle className='text-xl'>{adminTitle(siteName)}</CardTitle>
          <CardDescription>
            {siteName ? `Sign in to manage ${siteName}.` : 'Sign in to manage the website.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm
            next={safeNext}
            notice={error && Object.hasOwn(NOTICES, error) ? NOTICES[error] : undefined}
          />
        </CardContent>
      </Card>
    </main>
  );
}
