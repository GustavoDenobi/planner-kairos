import { TopBar } from '@kairos/ui/TopBar';
import { OrgPickerDropdown } from '@/ui/components/OrgPickerDropdown';
import { UserMenuDropdown } from '@/ui/components/UserMenuDropdown';
import { NotificationBell } from '@/ui/features/notifications/NotificationBell';

type MobileHeaderProps = {
  orgSlug: string;
};

export function MobileHeader({ orgSlug }: MobileHeaderProps) {
  return (
    <TopBar>
      <div className="min-w-0 flex-1">
        <OrgPickerDropdown orgSlug={orgSlug} />
      </div>
      <NotificationBell orgSlug={orgSlug} variant="icon" />
      <UserMenuDropdown />
    </TopBar>
  );
}
