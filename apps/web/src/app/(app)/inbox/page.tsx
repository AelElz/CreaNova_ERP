'use client';
import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { NotificationList, useMarkRead, useUnreadCount } from '@/components/notifications';
import { SignupApprovals } from '@/components/signup-approvals';
import { PageHeader } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { useMe } from '@/lib/session';
import { tr } from '@/lib/i18n';

type Tab = 'all' | 'unread';

/** The same list as behind the bell, on a page of its own. */
export default function InboxPage() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>('all');
  const count = useUnreadCount();
  const read = useMarkRead();
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title={tr('Notifications')} actions={count > 0 && <Button variant="ghost" onClick={() => read.mutate(undefined)}><CheckCheck className="h-4 w-4" />{tr('Mark all read')}</Button>} />
      {me.role === 'ADMIN' && <SignupApprovals />}
      <Segmented<Tab> label={tr('Notifications')} value={tab} onChange={setTab} className="mb-4" items={[{ value: 'all', label: tr('All') }, { value: 'unread', label: tr('Unread'), count, news: true }]} />
      <NotificationList unread={tab === 'unread'} />
    </div>
  );
}
