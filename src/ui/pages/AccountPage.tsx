import { BackButton } from '@/ui/components/BackButton';
import { UserAvatar } from '@/ui/components/UserAvatar';
import { DeleteAccountSection } from '@/ui/features/identity/DeleteAccountSection';
import { useUserProfile } from '@/ui/hooks/useUserProfile';

export function AccountPage() {
  const profile = useUserProfile();

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 p-6">
      <header className="flex items-center gap-3">
        <BackButton fallbackTo="/orgs" />
        <h1 className="text-2xl font-bold text-text">Minha conta</h1>
      </header>

      <section
        aria-labelledby="account-data-title"
        className="rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6"
      >
        <h2 id="account-data-title" className="font-semibold text-text">
          Dados da conta
        </h2>
        <div className="mt-3 flex items-center gap-3">
          <UserAvatar size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-text">
              {profile?.displayName ?? 'Usuário'}
            </p>
            {profile?.email && <p className="truncate text-sm text-muted">{profile.email}</p>}
          </div>
        </div>
      </section>

      <DeleteAccountSection />
    </div>
  );
}
