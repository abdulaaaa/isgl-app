import { visible } from './text';

it('leaves names and messages as they were written', () => {
  for (const text of [
    'Amina Example',
    '\u0645\u062D\u0645\u062F', // Arabic
    '\u0646\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645', // Persian, with a joiner
    '\uD83D\uDC68\u200D\uD83D\uDC67', // an emoji made with a joiner
    'Two\nlines\tand a tab',
    ' spaces stay ',
  ]) {
    expect(visible(text)).toBe(text);
  }
});

it('drops hidden, control and order-changing characters', () => {
  expect(visible('Am\u200Bi\u0000na\u202E')).toBe('Amina');
});

it.each(['\u200B\u200B', '\u3164', '\u200D', ' \u200E ', '\uFEFF', ''])(
  'treats text nobody can see as empty: %j',
  (text) => expect(visible(text)).toBe(''),
);
