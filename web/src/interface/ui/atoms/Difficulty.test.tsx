import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Difficulty, difficultyOf } from './Difficulty';

describe('Difficulty', () => {
  it('maps buy and sell to Easy, in kind to Advanced, LP and seat to Expert', () => {
    expect(difficultyOf('trade')).toEqual({ level: 1, label: 'Easy' });
    expect(difficultyOf('inKind')).toEqual({ level: 2, label: 'Advanced' });
    expect(difficultyOf('lp')).toEqual({ level: 3, label: 'Expert' });
    expect(difficultyOf('seat')).toEqual({ level: 3, label: 'Expert' });
  });

  it('fills one dot per level and names the level in words', () => {
    const html = renderToStaticMarkup(<Difficulty action="inKind" />);
    expect(html.match(/data-on="true"/g)).toHaveLength(2);
    expect(html.match(/data-on="false"/g)).toHaveLength(1);
    expect(html).toContain('Difficulty: </span>Advanced');
  });
});
