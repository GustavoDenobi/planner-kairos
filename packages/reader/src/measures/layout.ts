// Só o formato dos ajustes e as contas com ele, sem React: o que as camadas de
// armazenamento dos apps precisam.
export {
  EMPTY_MEASURE_LAYOUT,
  toMeasureLayout,
  type MeasureLayout,
} from './measure-layout';
export {
  measureRangePages,
  measureSections,
  type MeasureExcerpt,
  type MeasureSection,
} from './excerpt';
export { mergeMeasureLayouts, sameMeasureLayout } from './merge-measure-layout';
