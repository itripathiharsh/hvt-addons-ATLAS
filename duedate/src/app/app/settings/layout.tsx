import { Tabs } from '@/components/nav';
import { PageHead } from '@/components/ui';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHead eyebrow="Organisation" title="Settings" sub="Entities, reminders, the calendar feed, your team, default owners and the API that Atlas connects to." />
      <Tabs items={[
        { href: '/app/settings', label: 'General', exact: true },
        { href: '/app/settings/team', label: 'Team & roles' },
        { href: '/app/settings/rules', label: 'Default owners' },
        { href: '/app/settings/api', label: 'API keys & webhooks' },
      ]} />
      {children}
    </>
  );
}
