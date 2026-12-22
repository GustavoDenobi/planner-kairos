import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type * as pdfjs from "pdfjs-dist";
import type { ScoreAnnotation } from "../format";
import { isScaleZoomed, nextDoubleTapFitMode } from "../geometry";
import {
  annotationsBoundsRect,
  cropForPage,
  FULL_PAGE_RECT,
  getBasePageLayout,
  focusPageWork,
  getPageContentRect,
  peekPageContentRect,
  type PageContentRect,
  type PageLayoutSize,
} from "../render";
import type { PdfNavigationMode } from "./navigation-mode";
import {
  measureScrollbarWidth,
  resolveScrollVisiblePage,
  scrollVerticalToPage,
} from "./scroll-pages";
import { usePdfViewportGestures } from "./usePdfViewportGestures";
import { usePdfVisiblePages } from "./usePdfVisiblePages";

/** Distância do topo da tela até o ponto, em `goToPoint` alinhado ao topo. */
const POINT_TOP_OFFSET_PX = 50;

export type PageTransition = {
  /** Anima a troca de página (só no modo horizontal). */
  shouldAnimate: boolean;
  slideDirection: "next" | "prev";
  /** Muda a cada troca animada: use como `key` do quadro da página. */
  horizontalSlideKey: number;
};

export type UseScoreViewportOptions = {
  pdf: pdfjs.PDFDocumentProxy | null;
  numPages: number;
  navigation: PdfNavigationMode;
  /** Recorta as margens brancas das páginas. */
  detectContent: boolean;
  /** Pinça e arrasto ficam com a ferramenta (anotando, laser). */
  lockPageGestures: boolean;
  /** Leitura linha a linha (só na rolagem vertical): o swipe avança sistemas. */
  lineStepping?: boolean;
  /**
   * Altura do sistema mais alto (fração da altura da página). Com ela, o
   * ajuste à largura diminui até o sistema inteiro caber na tela.
   */
  lineFitHeight?: number | null;
  /** Linha a linha: largura (fração da página) da pauta mais larga. */
  lineFitWidth?: number | null;
  /** Bloqueia avançar/voltar página (ex.: enquanto anota). */
  navigationLocked: boolean;
  /** Chamado antes de `goToPage` trocar de página (ex.: salvar anotações). */
  onBeforePageChange?: () => void;
  /** Avisa a página exibida. */
  onPageChange?: (page: number) => void;
  /** Toque simples na página (fora de controles). */
  onSingleTap?: (point: { x: number; y: number }) => void;
  /** Pede ao leitor que vá para uma página (mude o nonce para repetir o pedido). */
  pageRequest?: { page: number; nonce: number } | null;
};

/** Páginas à frente da atual com as margens já medidas. */
const CONTENT_LOOKAHEAD_PAGES = 4;

/**
 * Página atual, zoom, ajuste à largura/página, recorte de margens, rolagem e
 * navegação do leitor. Não sabe de anotação nem de onde o PDF veio: o app
 * informa o que bloqueia a navegação e o que fazer antes de trocar de página.
 */
export function useScoreViewport<T extends ScoreAnnotation = ScoreAnnotation>({
  pdf,
  numPages,
  navigation,
  detectContent,
  lockPageGestures,
  lineStepping = false,
  lineFitHeight = null,
  lineFitWidth = null,
  navigationLocked,
  onBeforePageChange,
  onPageChange,
  onSingleTap,
  pageRequest = null,
}: UseScoreViewportOptions) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const verticalProgrammaticScrollRef = useRef(false);
  const [scale, setScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const fitScaleRef = useRef(fitScale);
  fitScaleRef.current = fitScale;
  const doubleTapFitRef = useRef<() => void>(() => {});
  const onSingleTapRef = useRef(onSingleTap);
  onSingleTapRef.current = onSingleTap;
  const onBeforePageChangeRef = useRef(onBeforePageChange);
  onBeforePageChangeRef.current = onBeforePageChange;
  /** Bumped whenever a page's content detection settles, to re-read the crops. */
  const [contentRectsVersion, setContentRectsVersion] = useState(0);
  const [shouldAnimate, setShouldAnimate] = useState(false);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [horizontalSlideKey, setHorizontalSlideKey] = useState(0);

  const getViewportElement = useCallback(() => {
    return navigation === "horizontal"
      ? viewportRef.current
      : scrollRef.current;
  }, [navigation]);

  const {
    pan,
    isGesturing,
    isZoomed,
    displayScale,
    visualScaleRatio,
    resetPan,
  } = usePdfViewportGestures({
    viewportRef: navigation === "horizontal" ? viewportRef : scrollRef,
    contentRef,
    renderScale: scale,
    setRenderScale: setScale,
    fitScale,
    navigation,
    lockPageGestures,
    lineStepping,
    enabled: Boolean(pdf) && numPages > 0,
    onDoubleTap: () => doubleTapFitRef.current(),
    onSingleTap: (point) => onSingleTapRef.current?.(point),
  });

  const visiblePages = usePdfVisiblePages(
    scrollRef,
    numPages,
    currentPage,
    navigation === "vertical" && Boolean(pdf) && numPages > 0,
  );

  // No layout, antes de as páginas pedirem para ser desenhadas.
  useLayoutEffect(() => {
    if (pdf) {
      focusPageWork(pdf, currentPage);
    }
  }, [pdf, currentPage]);

  const [currentPageBaseLayout, setCurrentPageBaseLayout] =
    useState<PageLayoutSize | null>(null);

  useEffect(() => {
    if (!pdf) {
      setCurrentPageBaseLayout(null);
      return;
    }

    let cancelled = false;
    void getBasePageLayout(pdf, currentPage).then((layout) => {
      if (!cancelled) {
        setCurrentPageBaseLayout(layout);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pdf, currentPage]);

  const pageRenderWidth = currentPageBaseLayout
    ? currentPageBaseLayout.width * displayScale
    : 800;

  const contentTransformStyle = useMemo<CSSProperties>(
    () => ({
      transform:
        visualScaleRatio !== 1
          ? `translate(${pan.x}px, ${pan.y}px) scale(${visualScaleRatio})`
          : `translate(${pan.x}px, ${pan.y}px)`,
      transformOrigin:
        navigation === "horizontal" ? "center center" : "top left",
      willChange: "transform" as const,
    }),
    [navigation, pan.x, pan.y, visualScaleRatio],
  );

  const applyFitScale = useCallback(
    (next: number, force = false) => {
      // Os refs andam junto, sem esperar o próximo render: dois ajustes
      // seguidos (a altura da tela mudando) não podem deixar a escala acima
      // do ajuste, o que pareceria zoom e desligaria a leitura linha a linha.
      const zoomed = !force && isScaleZoomed(scaleRef.current, fitScaleRef.current);
      fitScaleRef.current = next;
      setFitScale(next);
      if (!zoomed) {
        scaleRef.current = next;
        setScale(next);
        resetPan();
      }
    },
    [resetPan],
  );

  // Content detection works as a buffer: the page being accessed (and, in
  // vertical mode, the visible ones) goes first, then the next few pages in
  // order. Each page keeps its own crop. Measuring decodes the whole page, so
  // a long document is never measured all at once.
  const visiblePagesKey = [...visiblePages].sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!pdf || numPages === 0 || !detectContent) {
      return;
    }
    let cancelled = false;
    const queue: number[] = [];
    const enqueue = (pageNumber: number) => {
      if (
        pageNumber >= 1 &&
        pageNumber <= numPages &&
        !queue.includes(pageNumber)
      ) {
        queue.push(pageNumber);
      }
    };
    enqueue(currentPage);
    if (navigation === "vertical" && visiblePagesKey) {
      visiblePagesKey
        .split(",")
        .map(Number)
        .sort((a, b) => Math.abs(a - currentPage) - Math.abs(b - currentPage))
        .forEach(enqueue);
    }
    for (
      let pageNumber = currentPage + 1;
      pageNumber <= Math.min(numPages, currentPage + CONTENT_LOOKAHEAD_PAGES);
      pageNumber += 1
    ) {
      enqueue(pageNumber);
    }
    void (async () => {
      // Pages detected elsewhere (e.g. by the fit) still need a re-render.
      if (queue.some((pageNumber) => peekPageContentRect(pdf, pageNumber))) {
        setContentRectsVersion((version) => version + 1);
      }
      for (const pageNumber of queue) {
        if (peekPageContentRect(pdf, pageNumber)) {
          continue;
        }
        await getPageContentRect(pdf, pageNumber);
        if (cancelled) {
          return;
        }
        setContentRectsVersion((version) => version + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, numPages, detectContent, currentPage, navigation, visiblePagesKey]);

  /** Anotações por página: o app preenche; o ajuste de zoom as mantém visíveis. */
  const annotationsByPageRef = useRef<ReadonlyMap<number, readonly T[]>>(
    new Map(),
  );
  /** Coberturas visíveis por página: escondem conteúdo, então o recorte as ignora. */
  const visibleCoversByPageRef = useRef<ReadonlyMap<number, readonly T[]>>(
    new Map(),
  );

  /** The page's crop; null while its detection is still pending. */
  const contentCropForPage = useCallback(
    (
      pageNumber: number,
      annotations?: readonly T[],
    ): PageContentRect | null => {
      if (!detectContent || !pdf) {
        return FULL_PAGE_RECT;
      }
      return peekPageContentRect(pdf, pageNumber, annotations) ?? null;
    },
    // contentRectsVersion re-creates the callback as pages settle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [detectContent, pdf, contentRectsVersion],
  );

  const computeFitScale = useCallback(
    async (mode: "width" | "page") => {
      if (!pdf) {
        return null;
      }

      const container = getViewportElement();
      if (!container) {
        return null;
      }

      const fitPageNumber = currentPageRef.current;
      const page = await pdf.getPage(fitPageNumber);
      const fullViewport = page.getViewport({ scale: 1 });
      // The accessed page waits for its own detection before fitting.
      const detectedRect = detectContent
        ? await getPageContentRect(
            pdf,
            fitPageNumber,
            visibleCoversByPageRef.current.get(fitPageNumber),
          )
        : null;
      if (detectedRect) {
        setContentRectsVersion((version) => version + 1);
      }
      const crop = detectedRect
        ? cropForPage(
            detectedRect,
            annotationsBoundsRect(
              annotationsByPageRef.current.get(fitPageNumber) ?? [],
              fullViewport.width / fullViewport.height,
            ),
          )
        : FULL_PAGE_RECT;
      const viewport = {
        width: fullViewport.width * crop.width,
        height: fullViewport.height * crop.height,
      };
      // In vertical mode the fitted pages always scroll, but the scrollbar may
      // not exist yet when fitting (e.g. right after switching modes); reserve it.
      const reservedScrollbar =
        navigation === "vertical" &&
        container.scrollHeight <= container.clientHeight
          ? measureScrollbarWidth()
          : 0;
      const containerWidth = container.clientWidth - 16 - reservedScrollbar;
      const containerHeight = container.clientHeight - 16;
      if (containerWidth <= 0 || viewport.width <= 0) {
        return null;
      }

      if (mode === "width") {
        // A pauta mais larga também cabe: o zoom vale para o arquivo todo, e o
        // da capa (recorte estreito) cortaria a música nas laterais.
        const fitWidth = Math.max(
          viewport.width,
          fullViewport.width * Math.min(1, lineFitWidth ?? 0),
        );
        const widthScale = containerWidth / fitWidth;
        if (lineFitHeight && lineFitHeight > 0) {
          // Linha a linha: o sistema mais alto cabe inteiro na altura da tela.
          // (A barra da tela cheia some sozinha; não conta.)
          // A barra da tela cheia empurra a área só enquanto aparece: soma de volta.
          let transient = 0;
          for (const node of document.querySelectorAll<HTMLElement>("[data-reader-transient]")) {
            transient = Math.max(transient, Number(node.dataset.readerTransient) || 0);
          }
          const available = container.clientHeight + transient - 16;
          const lineScale = available / (fullViewport.height * lineFitHeight);
          if (lineScale > 0) return Math.min(widthScale, lineScale);
        }
        return widthScale;
      }

      if (containerHeight <= 0 || viewport.height <= 0) {
        return null;
      }

      return Math.min(
        containerWidth / viewport.width,
        containerHeight / viewport.height,
      );
    },
    [pdf, getViewportElement, navigation, detectContent, lineFitHeight, lineFitWidth],
  );

  const fitToWidth = useCallback(
    async (force = false) => {
      const next = await computeFitScale("width");
      if (next == null) {
        return;
      }
      applyFitScale(next, force);
    },
    [applyFitScale, computeFitScale],
  );

  const fitToPage = useCallback(
    async (force = false) => {
      const next = await computeFitScale("page");
      if (next == null) {
        return;
      }
      applyFitScale(next, force);
    },
    [applyFitScale, computeFitScale],
  );

  /** Reajusta ao modo de leitura (página inteira no horizontal, largura no vertical). */
  const refit = useCallback(() => {
    if (navigation === "horizontal") {
      void fitToPage();
    } else {
      void fitToWidth();
    }
  }, [navigation, fitToPage, fitToWidth]);

  const handleDoubleTapFit = useCallback(async () => {
    const [widthScale, pageScale] = await Promise.all([
      computeFitScale("width"),
      computeFitScale("page"),
    ]);
    if (widthScale == null || pageScale == null) {
      return;
    }

    if (
      nextDoubleTapFitMode(scaleRef.current, widthScale, pageScale) === "page"
    ) {
      await fitToPage(true);
      return;
    }

    await fitToWidth(true);
  }, [computeFitScale, fitToPage, fitToWidth]);
  doubleTapFitRef.current = () => {
    void handleDoubleTapFit();
  };

  useEffect(() => {
    if (!pdf || numPages === 0) {
      return;
    }
    refit();
  }, [pdf, numPages, refit]);

  useEffect(() => {
    if (!pdf || numPages === 0 || navigation !== "horizontal") {
      return;
    }

    void fitToPage();
  }, [pdf, numPages, navigation, currentPage, fitToPage]);

  useEffect(() => {
    if (!pdf || numPages === 0) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout>;
    const handleResize = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(refit, 150);
    };

    window.addEventListener("resize", handleResize);
    // Linha a linha a altura também conta: abrir o metrônomo encolhe a área.
    const container = lineFitHeight ? getViewportElement() : null;
    let lastHeight = container?.clientHeight ?? 0;
    const observer = container
      ? new ResizeObserver(() => {
          if (Math.abs(container.clientHeight - lastHeight) < 2) return;
          lastHeight = container.clientHeight;
          handleResize();
        })
      : null;
    if (container) observer?.observe(container);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [pdf, numPages, refit, lineFitHeight, getViewportElement]);

  useEffect(() => {
    resetPan();
  }, [navigation, resetPan]);

  useEffect(() => {
    if (navigation === "horizontal") {
      resetPan();
    }
  }, [currentPage, navigation, resetPan]);

  const scrollVerticalToPageProgrammatically = useCallback(
    (pageNumber: number) => {
      const container = scrollRef.current;
      if (!container) {
        return;
      }

      verticalProgrammaticScrollRef.current = true;
      scrollVerticalToPage(container, pageNumber);
      window.setTimeout(() => {
        verticalProgrammaticScrollRef.current = false;
      }, 150);
    },
    [],
  );

  useEffect(() => {
    if (navigation !== "vertical" || !pdf || numPages === 0) {
      return;
    }

    // O zoom de ajuste e o recorte das margens chegam depois do carregamento e
    // mudam a altura das páginas: realinha ao topo da página inicial enquanto o
    // layout se acomoda, até o usuário mexer ou o tempo acabar.
    const container = scrollRef.current;
    const content = contentRef.current;
    const targetPage = currentPageRef.current;
    let active = true;
    const align = () => {
      if (active) {
        scrollVerticalToPageProgrammatically(targetPage);
      }
    };
    const stop = () => {
      active = false;
    };
    const timeoutId = window.setTimeout(align, 0);
    const stopTimeoutId = window.setTimeout(stop, 2500);
    const observer = content ? new ResizeObserver(align) : null;
    if (content && observer) {
      observer.observe(content);
    }
    const userEvents = [
      "wheel",
      "touchstart",
      "pointerdown",
      "keydown",
    ] as const;
    userEvents.forEach((type) =>
      container?.addEventListener(type, stop, { passive: true }),
    );
    window.addEventListener("keydown", stop);

    return () => {
      active = false;
      clearTimeout(timeoutId);
      clearTimeout(stopTimeoutId);
      observer?.disconnect();
      userEvents.forEach((type) => container?.removeEventListener(type, stop));
      window.removeEventListener("keydown", stop);
    };
  }, [navigation, pdf, numPages, scrollVerticalToPageProgrammatically]);

  useEffect(() => {
    if (navigation !== "vertical" || !pdf || numPages === 0) {
      return;
    }

    const container = scrollRef.current;
    if (!container) {
      return;
    }

    let frameId = 0;
    const syncFromScroll = () => {
      const nextPage = resolveScrollVisiblePage(container);
      setCurrentPage((page) => {
        if (page === nextPage) {
          return page;
        }

        currentPageRef.current = nextPage;
        return nextPage;
      });
    };
    const onScroll = () => {
      if (verticalProgrammaticScrollRef.current || frameId !== 0) {
        return;
      }

      frameId = requestAnimationFrame(() => {
        frameId = 0;
        if (verticalProgrammaticScrollRef.current) {
          return;
        }
        syncFromScroll();
      });
    };

    container.addEventListener("scroll", onScroll, { passive: true });

    const initialSyncFrameId = requestAnimationFrame(() => {
      if (verticalProgrammaticScrollRef.current) {
        return;
      }
      syncFromScroll();
    });

    return () => {
      container.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(initialSyncFrameId);
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [navigation, pdf, numPages]);

  /** Página seguinte ou anterior dentro do documento (sem passar das pontas). */
  const stepPage = useCallback(
    (direction: "next" | "prev") => {
      if (navigationLocked) {
        return;
      }

      const targetPage =
        direction === "prev" ? currentPage - 1 : currentPage + 1;
      if (targetPage < 1 || targetPage > numPages) {
        return;
      }
      if (navigation === "horizontal") {
        setShouldAnimate(true);
        setSlideDirection(direction);
        setHorizontalSlideKey((key) => key + 1);
        currentPageRef.current = targetPage;
        setCurrentPage(targetPage);
      } else {
        setShouldAnimate(false);
        currentPageRef.current = targetPage;
        setCurrentPage(targetPage);
        requestAnimationFrame(() => {
          scrollVerticalToPageProgrammatically(targetPage);
        });
      }
    },
    [
      currentPage,
      navigationLocked,
      navigation,
      numPages,
      scrollVerticalToPageProgrammatically,
    ],
  );

  /** Vai para uma página (animada no horizontal, rolando no vertical). */
  const goToPage = useCallback(
    (targetPage: number) => {
      const page = Math.min(Math.max(1, targetPage), numPages);
      if (page === currentPage) {
        return;
      }

      onBeforePageChangeRef.current?.();

      if (navigation === "horizontal") {
        setShouldAnimate(true);
        setSlideDirection(page > currentPage ? "next" : "prev");
        setHorizontalSlideKey((key) => key + 1);
        currentPageRef.current = page;
        setCurrentPage(page);
        resetPan();
        return;
      }

      setShouldAnimate(false);
      currentPageRef.current = page;
      setCurrentPage(page);
      requestAnimationFrame(() => {
        scrollVerticalToPageProgrammatically(page);
      });
    },
    [
      currentPage,
      navigation,
      numPages,
      resetPan,
      scrollVerticalToPageProgrammatically,
    ],
  );

  /**
   * Troca de página sem animação nem rolagem (quem chama posiciona a rolagem,
   * ex.: um item do sumário que aponta para um ponto da página).
   */
  const jumpToPage = useCallback(
    (page: number) => {
      setShouldAnimate(false);
      currentPageRef.current = page;
      setCurrentPage(page);
      resetPan();
    },
    [resetPan],
  );

  /**
   * Vai direto para um ponto da página. No vertical rola até ele, deixando-o
   * perto do topo ou no meio da tela; sem ponto, usa o centro da página.
   */
  const goToPoint = useCallback(
    (
      targetPage: number,
      point: { x?: number | null; y?: number | null },
      align: "top" | "center" = "center",
    ) => {
      const page = Math.min(Math.max(1, targetPage), numPages);
      jumpToPage(page);
      if (navigation === "horizontal") {
        return;
      }
      requestAnimationFrame(() => {
        const container = scrollRef.current;
        const pageEl = container?.querySelector<HTMLElement>(
          `[data-page-number="${page}"]`,
        );
        if (!container || !pageEl) {
          return;
        }
        const offsetY = pageEl.offsetHeight * (point.y ?? 0.5);
        const offsetX = pageEl.offsetWidth * (point.x ?? 0.5);
        const topGap =
          align === "top" ? POINT_TOP_OFFSET_PX : container.clientHeight / 2;
        container.scrollTop = Math.max(0, pageEl.offsetTop + offsetY - topGap);
        container.scrollLeft = Math.max(
          0,
          pageEl.offsetLeft + offsetX - container.clientWidth / 2,
        );
      });
    },
    [jumpToPage, navigation, numPages],
  );

  /** Página de entrada de um documento recém-aberto, com a animação de chegada. */
  const enterDocument = useCallback(
    (page: number, entryDirection?: "next" | "prev") => {
      currentPageRef.current = page;
      setCurrentPage(page);
      setShouldAnimate(Boolean(entryDirection));
      setSlideDirection(entryDirection ?? "next");
    },
    [],
  );

  const goToPageRef = useRef(goToPage);
  goToPageRef.current = goToPage;
  const handledPageRequestRef = useRef<number | null>(null);

  useEffect(() => {
    if (pdf) {
      onPageChange?.(currentPage);
    }
  }, [currentPage, onPageChange, pdf]);

  useEffect(() => {
    if (
      !pageRequest ||
      !pdf ||
      handledPageRequestRef.current === pageRequest.nonce
    ) {
      return;
    }
    handledPageRequestRef.current = pageRequest.nonce;
    goToPageRef.current(pageRequest.page);
  }, [pageRequest, pdf]);

  const transition: PageTransition = {
    shouldAnimate,
    slideDirection,
    horizontalSlideKey,
  };

  return {
    viewportRef,
    scrollRef,
    contentRef,
    getViewportElement,
    currentPage,
    currentPageRef,
    scale,
    setScale,
    displayScale,
    pan,
    isGesturing,
    isZoomed,
    resetPan,
    contentTransformStyle,
    pageRenderWidth,
    visiblePages,
    contentCropForPage,
    annotationsByPageRef,
    visibleCoversByPageRef,
    fitToWidth,
    fitToPage,
    refit,
    transition,
    stepPage,
    goToPage,
    jumpToPage,
    goToPoint,
    enterDocument,
  };
}

export type ScoreViewport<T extends ScoreAnnotation = ScoreAnnotation> =
  ReturnType<typeof useScoreViewport<T>>;
