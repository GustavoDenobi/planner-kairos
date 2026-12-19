import type { ReactNode, Ref } from 'react';

export const pageContentClass = 'w-full max-w-6xl';

export const listPageHeightClass = 'min-h-0 flex-1';

/** ~1/3 da viewport — respiro após o último item em áreas com scroll. */
export const scrollContentEndPaddingClass = 'scroll-content-end-padding';

export const listScrollAreaClass = `min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`;

type ListPageLayoutProps = {
  header: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  scrollRef?: Ref<HTMLDivElement>;
};

export function ListPageLayout({
  header,
  toolbar,
  children,
  scrollRef,
}: ListPageLayoutProps) {
  return (
    <div
      className={`flex flex-col ${pageContentClass} ${listPageHeightClass}`}
    >
      <div className="shrink-0 space-y-4 pb-6">
        {header}
        {toolbar}
      </div>
      <div
        ref={scrollRef}
        className={listScrollAreaClass}
      >
        {children}
      </div>
    </div>
  );
}
