// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MeasureLayer } from './MeasureLayer';

type Props = Parameters<typeof MeasureLayer>[0];

const first = { pageNumber: 1, index: 0, measure: 0 };
const props = {
  pageNumber: 1,
  bands: [{ top: 0.1, bottom: 0.3, staffTop: 0.1, staffBottom: 0.3 }],
  systems: [{ starts: [0.1, 0.5], measures: [{ number: 1 }, { number: 2 }] }],
  current: null,
  startAt: null,
} as unknown as Props;

afterEach(cleanup);

describe('MeasureLayer', () => {
  it('pinta o compasso que toca só com o destaque ligado', () => {
    const { container, rerender } = render(<MeasureLayer {...props} current={first} />);
    expect(container.querySelectorAll('[data-playing-measure]')).toHaveLength(1);
    rerender(<MeasureLayer {...props} current={first} startAt={first} highlightPlaying={false} />);
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });

  it('sem o destaque, o começo escolhido continua marcado enquanto está parado', () => {
    const { container } = render(
      <MeasureLayer {...props} startAt={first} highlightPlaying={false} />,
    );
    expect(container.querySelectorAll('span')).toHaveLength(1);
  });
});
