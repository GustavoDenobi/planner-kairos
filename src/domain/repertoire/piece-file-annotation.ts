import type { AnnotationGeometry, AnnotationLayer, AnnotationType, ScoreAnnotation } from '@kairos/reader/format';

export type PdfAnnotation = ScoreAnnotation & {
  organizationId: string;
  pieceFileId: string;
  authorUserId: string;
  sectionId: string | null;
  annotationSetId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreatePdfAnnotationInput = {
  pieceFileId: string;
  pageNumber: number;
  layer: AnnotationLayer;
  type: AnnotationType;
  geometry: AnnotationGeometry;
  color: string;
  sectionId?: string | null;
  annotationSetId?: string | null;
};

export type UpdatePdfAnnotationInput = {
  geometry?: AnnotationGeometry;
  color?: string;
};

