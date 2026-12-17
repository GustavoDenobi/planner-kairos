// Rolagem contínua: cada página é um elemento com `data-page-number`.

/** Rola o contêiner até o topo da página. */
export function scrollVerticalToPage(container: HTMLElement, pageNumber: number) {
  const pageEl = container.querySelector(
    `[data-page-number="${pageNumber}"]`,
  ) as HTMLElement | null;
  if (!pageEl || pageEl.getBoundingClientRect().height <= 0) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const pageRect = pageEl.getBoundingClientRect();
  container.scrollTop += pageRect.top - containerRect.top;
}

/** Página cujo centro está mais perto do meio da área visível. */
export function resolveScrollVisiblePage(container: HTMLElement): number {
  const pages = container.querySelectorAll("[data-page-number]");
  if (pages.length === 0) {
    return 1;
  }

  const containerRect = container.getBoundingClientRect();
  const viewportMid = containerRect.top + containerRect.height / 2;
  let visiblePage = 1;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const pageNode of pages) {
    const pageEl = pageNode as HTMLElement;
    const pageNumber = Number.parseInt(pageEl.dataset.pageNumber ?? "1", 10);
    const pageRect = pageEl.getBoundingClientRect();
    if (pageRect.height <= 0) {
      continue;
    }

    const pageMid = pageRect.top + pageRect.height / 2;
    const distance = Math.abs(pageMid - viewportMid);
    if (distance < bestDistance) {
      bestDistance = distance;
      visiblePage = pageNumber;
    }
  }

  return visiblePage;
}

let cachedScrollbarWidth: number | null = null;

export function measureScrollbarWidth(): number {
  if (cachedScrollbarWidth == null) {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll";
    document.body.appendChild(probe);
    cachedScrollbarWidth = probe.offsetWidth - probe.clientWidth;
    probe.remove();
  }
  return cachedScrollbarWidth;
}
