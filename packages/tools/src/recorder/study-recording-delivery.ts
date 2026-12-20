import type { StudyRecordingRecord } from './recording-types';
import {
  sanitizeStudyRecordingFilename,
  studyRecordingFileExtension,
} from './study-recording-format';

export { isShareCancellation } from '@kairos/ui/share-cancellation';

export function studyRecordingDownloadFilename(record: StudyRecordingRecord): string {
  const base = sanitizeStudyRecordingFilename(record.title);
  const extension = studyRecordingFileExtension(record.mimeType);
  const lower = base.toLowerCase();
  if (lower.endsWith(`.${extension}`)) {
    return base;
  }
  return `${base}.${extension}`;
}

export function studyRecordingFile(record: StudyRecordingRecord, audio: Blob): File {
  return new File([audio], studyRecordingDownloadFilename(record), {
    type: record.mimeType || 'application/octet-stream',
  });
}
