import { BackButton } from '@kairos/ui/BackButton';
import { pageContentClass } from '@kairos/ui/ListPageLayout';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import policy from '../legal/privacidade.md?raw';

/** O mesmo texto da página pública (`npm run leitor:assets`), disponível sem internet. */
export function PrivacyPage() {
  return (
    <div className={`${pageContentClass} space-y-4`}>
      <div className="flex items-center gap-3">
        <BackButton fallbackTo="/ferramentas" />
        <h1 className="text-xl font-semibold text-text sm:text-2xl">Política de Privacidade</h1>
      </div>
      <article className="rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6">
        <MarkdownContent markdown={policy} />
      </article>
    </div>
  );
}
