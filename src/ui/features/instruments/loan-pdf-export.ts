import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib';
import type { InstrumentPhotoWithUrl } from '@/application/instruments';
import type { InstrumentLoanWithInstrument } from '@/domain/instruments';
import {
  conditionLabel,
  formatDateTime,
  formatLocalDate,
  instrumentDescription,
  LOAN_STATUS_LABEL,
} from './instrument-labels';

export type LoanPdfInput = {
  organizationName: string;
  loan: InstrumentLoanWithInstrument;
  checkoutPhotos: InstrumentPhotoWithUrl[];
  returnPhotos: InstrumentPhotoWithUrl[];
};

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BODY_SIZE = 10;
const LINE_GAP = 1.45;

type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont };
type Run = { text: string; font: PDFFont };

/** Texto que o PDF consegue escrever com as fontes padrão (WinAnsi). */
function sanitize(text: string, font: PDFFont): string {
  const supported = new Set(font.getCharacterSet());
  let out = '';
  for (const char of text.normalize('NFC')) {
    const code = char.codePointAt(0) ?? 0;
    if (supported.has(code)) {
      out += char;
    } else if (char === '\t') {
      out += ' ';
    } else if (/\p{M}/u.test(char)) {
      // acento solto: descarta
    } else {
      out += '?';
    }
  }
  return out;
}

/** **negrito**, *itálico* e [texto](link) viram trechos com a fonte certa. */
function parseInline(text: string, fonts: Fonts): Run[] {
  const runs: Run[] = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) {
      runs.push({ text: text.slice(last, index), font: fonts.regular });
    }
    if (match[1] !== undefined) {
      runs.push({ text: match[1], font: fonts.bold });
    } else if (match[2] !== undefined) {
      runs.push({ text: match[2], font: fonts.italic });
    } else {
      runs.push({ text: `${match[3]} (${match[4]})`, font: fonts.regular });
    }
    last = index + match[0].length;
  }
  if (last < text.length) {
    runs.push({ text: text.slice(last), font: fonts.regular });
  }
  return runs;
}

class PdfWriter {
  private page: PDFPage;
  private y: number;

  constructor(
    private readonly doc: PDFDocument,
    private readonly fonts: Fonts,
    private readonly rgb: (r: number, g: number, b: number) => RGB,
    private readonly footer: string,
  ) {
    this.page = this.newPage();
    this.y = PAGE_HEIGHT - MARGIN;
  }

  private newPage(): PDFPage {
    const page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
    return page;
  }

  ensure(height: number) {
    if (this.y - height < MARGIN + 20) {
      this.page = this.newPage();
    }
  }

  space(amount: number) {
    this.y -= amount;
  }

  get muted() {
    return this.rgb(0.42, 0.45, 0.5);
  }

  /** Parágrafo com quebra de linha automática. */
  paragraph(
    runs: Run[],
    options: { size?: number; indent?: number; bullet?: string; color?: RGB } = {},
  ) {
    const size = options.size ?? BODY_SIZE;
    const indent = options.indent ?? 0;
    const lineHeight = size * LINE_GAP;
    const maxWidth = CONTENT_WIDTH - indent;
    const color = options.color ?? this.rgb(0.1, 0.1, 0.12);

    type Word = { text: string; font: PDFFont; width: number };
    const words: Word[] = [];
    for (const run of runs) {
      const clean = sanitize(run.text, run.font);
      for (const piece of clean.split(/(\s+)/)) {
        if (piece === '') {
          continue;
        }
        const text = /^\s+$/.test(piece) ? ' ' : piece;
        words.push({ text, font: run.font, width: run.font.widthOfTextAtSize(text, size) });
      }
    }

    const lines: Word[][] = [];
    let line: Word[] = [];
    let lineWidth = 0;
    for (const word of words) {
      if (word.text === ' ' && line.length === 0) {
        continue;
      }
      if (lineWidth + word.width > maxWidth && line.length > 0 && word.text !== ' ') {
        lines.push(line);
        line = [];
        lineWidth = 0;
      }
      line.push(word);
      lineWidth += word.width;
    }
    if (line.length > 0) {
      lines.push(line);
    }

    lines.forEach((lineWords, lineIndex) => {
      this.ensure(lineHeight);
      this.y -= size;
      if (options.bullet && lineIndex === 0) {
        this.page.drawText(sanitize(options.bullet, this.fonts.regular), {
          x: MARGIN + indent - 10,
          y: this.y,
          size,
          font: this.fonts.regular,
          color,
        });
      }
      let x = MARGIN + indent;
      for (const word of lineWords) {
        if (word.text !== ' ') {
          this.page.drawText(word.text, { x, y: this.y, size, font: word.font, color });
        }
        x += word.width;
      }
      this.y -= lineHeight - size;
    });
  }

  text(text: string, options: { size?: number; bold?: boolean; color?: RGB } = {}) {
    this.paragraph([{ text, font: options.bold ? this.fonts.bold : this.fonts.regular }], options);
  }

  heading(text: string, size = 12) {
    this.ensure(size * 3);
    this.space(size * 0.8);
    this.text(text, { size, bold: true });
    this.space(3);
  }

  /** Rótulo em negrito à esquerda, valor à direita. */
  row(label: string, value: string) {
    this.ensure(BODY_SIZE * LINE_GAP);
    this.page.drawText(sanitize(label, this.fonts.bold), {
      x: MARGIN,
      y: this.y - BODY_SIZE,
      size: BODY_SIZE,
      font: this.fonts.bold,
      color: this.muted,
    });
    this.paragraph([{ text: value, font: this.fonts.regular }], { indent: 140 });
    this.space(2);
  }

  markdown(markdown: string) {
    for (const rawLine of markdown.split('\n')) {
      const line = rawLine.trimEnd();
      if (line.trim() === '') {
        this.space(BODY_SIZE * 0.6);
        continue;
      }
      const heading = /^(#{1,6})\s+(.*)$/.exec(line);
      if (heading) {
        const level = heading[1]!.length;
        this.heading(heading[2]!.replace(/\*\*/g, ''), level <= 1 ? 13 : 11);
        continue;
      }
      const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
      if (bullet) {
        this.paragraph(parseInline(bullet[1]!, this.fonts), { indent: 14, bullet: '•' });
        continue;
      }
      const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
      if (numbered) {
        this.paragraph(parseInline(numbered[2]!, this.fonts), {
          indent: 18,
          bullet: `${numbered[1]}.`,
        });
        continue;
      }
      this.paragraph(parseInline(line, this.fonts));
    }
  }

  box(lines: { text: string; bold?: boolean; size?: number }[]) {
    const padding = 8;
    const heights = lines.map((line) => (line.size ?? BODY_SIZE) * LINE_GAP);
    const total = heights.reduce((sum, h) => sum + h, 0) + padding * 2;
    this.ensure(total);
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - total,
      width: CONTENT_WIDTH,
      height: total,
      color: this.rgb(0.93, 0.98, 0.95),
      borderColor: this.rgb(0.6, 0.85, 0.7),
      borderWidth: 0.8,
    });
    this.y -= padding;
    for (const line of lines) {
      this.paragraph([{ text: line.text, font: line.bold ? this.fonts.bold : this.fonts.regular }], {
        size: line.size,
        indent: padding,
      });
    }
    this.y -= padding;
  }

  async photos(title: string, photos: InstrumentPhotoWithUrl[]) {
    if (photos.length === 0) {
      return;
    }
    const gap = 12;
    const cellWidth = (CONTENT_WIDTH - gap) / 2;
    const maxCellHeight = 220;

    const images = await Promise.all(
      photos.map(async (photo) => {
        try {
          const response = await fetch(photo.url);
          if (!response.ok) {
            return null;
          }
          return await this.doc.embedJpg(await response.arrayBuffer());
        } catch {
          return null;
        }
      }),
    );

    const rows: { images: typeof images; sizes: { width: number; height: number }[]; height: number }[] = [];
    for (let i = 0; i < images.length; i += 2) {
      const pair = images.slice(i, i + 2);
      const sizes = pair.map((image) =>
        image ? image.scaleToFit(cellWidth, maxCellHeight) : { width: cellWidth, height: 40 },
      );
      rows.push({ images: pair, sizes, height: Math.max(...sizes.map((s) => s.height)) });
    }

    // O título não fica sozinho no pé da página: vai junto com a primeira linha de fotos.
    this.ensure(12 * 3 + (rows[0]?.height ?? 0) + gap);
    this.heading(title);

    for (const { images: pair, sizes, height: rowHeight } of rows) {
      this.ensure(rowHeight + gap);
      pair.forEach((image, column) => {
        const size = sizes[column]!;
        const x = MARGIN + column * (cellWidth + gap) + (cellWidth - size.width) / 2;
        const y = this.y - size.height;
        if (image) {
          this.page.drawImage(image, { x, y, width: size.width, height: size.height });
        } else {
          this.page.drawText('Foto indisponível', {
            x: MARGIN + column * (cellWidth + gap),
            y: this.y - 20,
            size: 9,
            font: this.fonts.italic,
            color: this.muted,
          });
        }
      });
      this.y -= rowHeight + gap;
    }
  }

  stampFooters() {
    const pages = this.doc.getPages();
    pages.forEach((page, index) => {
      const label = sanitize(`${this.footer}  ·  Página ${index + 1} de ${pages.length}`, this.fonts.regular);
      page.drawText(label, {
        x: MARGIN,
        y: MARGIN - 20,
        size: 8,
        font: this.fonts.regular,
        color: this.muted,
      });
    });
  }
}

export function loanPdfFilename(loan: InstrumentLoanWithInstrument): string {
  const base = `emprestimo-${loan.instrument.assetTag ?? loan.instrument.name}-${loan.musicianName}`;
  const slug = base
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `${slug || 'emprestimo'}.pdf`;
}

/** Monta o PDF do empréstimo: resumo, termo, aceite, devolução e fotos. */
export async function buildLoanPdf({
  organizationName,
  loan,
  checkoutPhotos,
  returnPhotos,
}: LoanPdfInput): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(`Empréstimo: ${loan.instrument.name} - ${loan.musicianName}`);
  doc.setCreator('Kairós');
  doc.setProducer('Kairós');
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };

  const footer = `${organizationName} · Gerado em ${formatDateTime(new Date().toISOString())}`;
  const w = new PdfWriter(doc, fonts, rgb, footer);

  w.text(organizationName, { size: 9, color: w.muted });
  w.space(4);
  w.text('Empréstimo de instrumento', { size: 18, bold: true });
  w.space(4);
  w.text(`Situação: ${LOAN_STATUS_LABEL[loan.status]}`, { size: 10, color: w.muted });

  w.heading('Resumo');
  w.row('Instrumento', instrumentDescription(loan.instrument));
  if (loan.instrument.assetTag) {
    w.row('Nº de patrimônio', loan.instrument.assetTag);
  }
  if (loan.instrument.serialNumber) {
    w.row('Nº de série', loan.instrument.serialNumber);
  }
  w.row('Músico', loan.musicianName);
  w.row('Criado em', formatDateTime(loan.createdAt));
  w.row('Estado na entrega', conditionLabel(loan.checkoutCondition));
  if (loan.checkoutNotes) {
    w.row('Observações da entrega', loan.checkoutNotes);
  }
  w.row('Devolução prevista', loan.dueOn ? formatLocalDate(loan.dueOn) : 'Quando a organização solicitar');
  if (loan.activatedAt) {
    w.row('Entregue em', formatDateTime(loan.activatedAt));
  }
  if (loan.returnedAt) {
    w.row('Devolvido em', formatDateTime(loan.returnedAt));
    w.row('Estado na devolução', loan.returnCondition ? conditionLabel(loan.returnCondition) : '-');
    if (loan.returnNotes) {
      w.row('Observações da devolução', loan.returnNotes);
    }
  }
  if (loan.cancelledAt) {
    w.row('Cancelado em', formatDateTime(loan.cancelledAt));
  }

  w.space(6);
  w.heading(loan.termTitle, 14);
  w.markdown(loan.termMarkdown);
  w.space(8);

  if (loan.acceptance) {
    const how = loan.acceptance.method === 'digital' ? 'Aceito pelo app' : 'Assinado presencialmente';
    w.box([
      {
        text: `${how} por ${loan.acceptance.signerName} em ${formatDateTime(loan.acceptance.acceptedAt)}.`,
        bold: true,
      },
      { text: `Versão do termo: ${loan.acceptance.termVersion}`, size: 8 },
      { text: `Código do termo (SHA-256): ${loan.acceptance.termHash}`, size: 8 },
    ]);
  } else if (loan.status === 'pending_acceptance') {
    w.text('Termo ainda não aceito.', { color: w.muted });
    w.space(30);
    w.text('_______________________________________________');
    w.text(`Assinatura (${loan.musicianName} ou responsável legal)          Data: ____/____/______`, {
      size: 9,
      color: w.muted,
    });
  }

  await w.photos('Fotos da entrega', checkoutPhotos);
  await w.photos('Fotos da devolução', returnPhotos);

  w.stampFooters();
  return doc.save();
}
