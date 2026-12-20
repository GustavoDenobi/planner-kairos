import type * as pdfjs from 'pdfjs-dist';

/**
 * Desenhar uma página de um método escaneado pode pedir mais de 100 MB só para
 * decodificar a imagem. Por isso o trabalho é feito uma página por vez, começando
 * pela mais próxima da que está na tela, e o que o pdf.js decodificou é solto logo
 * depois. Sem isso, rolar um documento longo acumula atraso até o sistema fechar o app.
 */
export type PageWorkKind = 'render' | 'sample';

type Job = {
  pageNumber: number;
  kind: PageWorkKind;
  run: () => Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
};

/** Página cujo conteúdo decodificado é mantido: a medição e o desenho usam o mesmo. */
const MAX_DECODED_PAGES = 2;
/** Com a fila vazia por este tempo, solta tudo. */
const RELEASE_DELAY_MS = 1_000;
/** Até aqui a página está na tela ou logo ao lado. */
const NEAR_DISTANCE = 2;
/** Medir margens de páginas mais longe espera a leitura assentar. */
const FAR_SAMPLE_QUIET_MS = 600;
/** Trocas de página mais rápidas que isto são passagem: nada começa até parar. */
const FLYING_MS = 250;
/** Depois de medida, a página leva um instante para pedir o desenho. */
const AFTER_SAMPLE_MS = 40;

class PageWorkQueue {
  private jobs: Job[] = [];
  private running = false;
  private focusedPage = 1;
  private focusedAt = Number.NEGATIVE_INFINITY;
  private flyingUntil = Number.NEGATIVE_INFINITY;
  private decodedPages: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly pdf: pdfjs.PDFDocumentProxy) {}

  focus(pageNumber: number) {
    if (pageNumber !== this.focusedPage) {
      this.focusedPage = pageNumber;
      const now = performance.now();
      if (now - this.focusedAt < FLYING_MS) {
        this.flyingUntil = now + FLYING_MS;
      }
      this.focusedAt = now;
    }
  }

  add(pageNumber: number, kind: PageWorkKind, run: () => Promise<void>) {
    let job!: Job;
    const done = new Promise<void>((resolve, reject) => {
      job = { pageNumber, kind, run, resolve, reject };
    });
    this.jobs.push(job);
    // No próximo passo, para quem pediu junto entrar na mesma ordenação.
    queueMicrotask(() => this.next());
    return {
      done,
      /** Tira da fila. O que já começou cabe a quem pediu cancelar. */
      cancel: () => {
        this.jobs = this.jobs.filter((queued) => queued !== job);
      },
    };
  }

  private distance(pageNumber: number) {
    return Math.abs(pageNumber - this.focusedPage);
  }

  /** Menor vem primeiro. */
  private order(job: Job) {
    const distance = this.distance(job.pageNumber);
    // Página já decodificada custa quase nada: aproveita antes de soltá-la.
    if (distance <= NEAR_DISTANCE && this.decodedPages.includes(job.pageNumber)) {
      return distance - NEAR_DISTANCE - 1;
    }
    // Na mesma distância, medir vem depois de desenhar.
    return job.kind === 'sample' ? distance + 0.5 : distance;
  }

  private schedule(callback: () => void, delay: number) {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      callback();
    }, delay);
  }

  private next() {
    if (this.running) {
      return;
    }
    const job = this.jobs.reduce<Job | null>(
      (best, candidate) => (best && this.order(best) <= this.order(candidate) ? best : candidate),
      null,
    );
    if (!job) {
      this.schedule(() => this.releaseDecoded(0), RELEASE_DELAY_MS);
      return;
    }
    const isFarSample = job.kind === 'sample' && this.distance(job.pageNumber) > NEAR_DISTANCE;
    const startAt = isFarSample
      ? Math.max(this.flyingUntil, this.focusedAt + FAR_SAMPLE_QUIET_MS)
      : this.flyingUntil;
    const wait = startAt - performance.now();
    if (wait > 0) {
      this.schedule(() => this.next(), wait);
      return;
    }
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.jobs = this.jobs.filter((queued) => queued !== job);
    this.running = true;
    void job
      .run()
      .then(job.resolve, job.reject)
      .then(() => {
        this.running = false;
        this.decodedPages = [
          ...this.decodedPages.filter((page) => page !== job.pageNumber),
          job.pageNumber,
        ];
        this.releaseDecoded(MAX_DECODED_PAGES);
        if (job.kind === 'sample') {
          this.schedule(() => this.next(), AFTER_SAMPLE_MS);
        } else {
          this.next();
        }
      });
  }

  private releaseDecoded(keep: number) {
    const released = this.decodedPages.splice(0, Math.max(0, this.decodedPages.length - keep));
    for (const pageNumber of released) {
      void this.pdf.getPage(pageNumber).then(
        (page) => page.cleanup(),
        // O documento já foi fechado: não há o que soltar.
        () => {},
      );
    }
  }
}

const queues = new WeakMap<pdfjs.PDFDocumentProxy, PageWorkQueue>();

function queueFor(pdf: pdfjs.PDFDocumentProxy): PageWorkQueue {
  let queue = queues.get(pdf);
  if (!queue) {
    queue = new PageWorkQueue(pdf);
    queues.set(pdf, queue);
  }
  return queue;
}

/** Página na tela: o trabalho começa pelas mais próximas dela. */
export function focusPageWork(pdf: pdfjs.PDFDocumentProxy, pageNumber: number): void {
  queueFor(pdf).focus(pageNumber);
}

/** Põe na fila um trabalho que desenha a página (na tela ou só para medir as margens). */
export function schedulePageWork(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  kind: PageWorkKind,
  run: () => Promise<void>,
) {
  return queueFor(pdf).add(pageNumber, kind, run);
}
