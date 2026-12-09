import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { AdminRowActions } from '@/features/users/components/admin-row-actions';
import { InviteDialog } from '@/features/users/components/invite-form';
import { requireOwner } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Users & roles' };

export default async function UsersPage() {
  const { supabase, user } = await requireOwner();
  const { data: admins, error } = await supabase.rpc('list_admins');
  if (error) throw error;

  return (
    <PageContainer
      pageTitle='Users & roles'
      pageDescription='Owners manage users and everything else; editors edit and publish content.'
      pageHeaderAction={<InviteDialog />}
    >
      <div className='rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className='w-10'>
                <span className='sr-only'>Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((admin) => (
              <TableRow key={admin.user_id}>
                <TableCell className='break-all'>
                  {admin.email}
                  {admin.user_id === user.id && (
                    <span className='text-muted-foreground'> (you)</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={admin.role === 'owner' ? 'default' : 'secondary'}
                    className='capitalize'
                  >
                    {admin.role}
                  </Badge>
                </TableCell>
                <TableCell className='whitespace-nowrap'>
                  {admin.last_sign_in_at
                    ? formatDateTime(admin.last_sign_in_at)
                    : 'Invited, not signed in yet'}
                </TableCell>
                <TableCell>
                  <AdminRowActions
                    userId={admin.user_id}
                    email={admin.email}
                    role={admin.role as 'owner' | 'editor'}
                    isSelf={admin.user_id === user.id}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </PageContainer>
  );
}
