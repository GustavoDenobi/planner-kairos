import { BottomNavBar } from '@kairos/ui/BottomNavBar';
import { IconDownload } from '@kairos/ui/icons';
import { useOrg } from '@/ui/app/OrgProvider';
import { PWA_INSTALL_BANNER_LABEL } from '@/ui/features/pwa/pwa-install-labels';
import { usePwaInstallContext } from '@/ui/features/pwa/PwaInstallContext';
import { getNavItemsForOrg, type NavItem } from '@/ui/layouts/nav-config';

type BottomNavProps = {
  orgSlug: string;
};

function isOverflowItem(item: NavItem): boolean {
  return item.mobileOverflow === true || item.adminOnly === true;
}

export function BottomNav({ orgSlug }: BottomNavProps) {
  const { organizations, isPlatformAdmin } = useOrg();
  const pwaInstall = usePwaInstallContext();

  const org = organizations.find((o) => o.slug === orgSlug);
  const navItems = getNavItemsForOrg(org, isPlatformAdmin);
  const toBarItem = (item: NavItem) => ({
    to: `/${orgSlug}/${item.to}`,
    label: item.label,
    icon: item.icon,
  });

  return (
    <BottomNavBar
      items={navItems.filter((item) => !isOverflowItem(item)).map(toBarItem)}
      overflowItems={navItems.filter(isOverflowItem).map(toBarItem)}
      // Atalho fixo: o banner de instalação some por 30 dias quando fechado.
      overflowActions={
        pwaInstall.installable
          ? [
              {
                id: 'instalar',
                label: PWA_INSTALL_BANNER_LABEL,
                icon: <IconDownload className="h-5 w-5 shrink-0 text-primary" />,
                onSelect: () => pwaInstall.openModal(),
              },
            ]
          : []
      }
    />
  );
}
