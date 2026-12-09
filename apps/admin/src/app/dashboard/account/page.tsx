import PageContainer from '@/components/layout/page-container';
import { PasswordForm } from '@/features/account/components/password-form';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Account' };

export default async function AccountPage() {
  const { user, role } = await requireAdmin();
  return (
    <PageContainer
      pageTitle='Account'
      pageDescription={`Signed in as ${user.email ?? 'an admin'} (${role}). Invited? Choose your password here.`}
    >
      <PasswordForm />
    </PageContainer>
  );
}
