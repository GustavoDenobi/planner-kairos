import { pageContentClass } from '@kairos/ui/ListPageLayout';

export function SetlistsPage() {
  return (
    <div className={`${pageContentClass} space-y-6`}>
      <h1 className="text-2xl font-semibold text-text">Setlist</h1>
      <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
        Os setlists chegam em uma próxima versão.
      </p>
    </div>
  );
}
