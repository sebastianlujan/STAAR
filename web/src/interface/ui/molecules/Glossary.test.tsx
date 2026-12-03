import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GLOSSARY, Glossary } from './Glossary';

describe('Glossary', () => {
  it('lists each term as a hint with its explanation', () => {
    const html = renderToStaticMarkup(<Glossary terms={['seat', 'rent']} />);
    expect(html).toContain('>seat</button>');
    expect(html).toContain(GLOSSARY.rent);
    expect(html).not.toContain(GLOSSARY.grade);
  });
});
