// Cleans what people type. Pure TS (no React / React Native).

// Characters nobody can see, or that show text in another order than it was written. The joiners and
// direction marks (200C to 200F) stay: Persian, Urdu, Arabic and emoji need them. Built from escapes
// because the phones' JavaScript engine may not know \p{...}.
const HIDDEN = new RegExp(
  '[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F' + // control characters
    '\\u00AD\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180E\\u200B' +
    '\\u2060-\\u2064\\u206A-\\u206F\\u3164\\uFEFF\\uFFA0' + // drawn as nothing
    '\\u202A-\\u202E\\u2066-\\u2069]', // reverse the order
  'g',
);
const NOTHING_SEEN = /^[\s\u200C-\u200F]*$/;

/** The text without hidden characters, or nothing when no one could see any of it. */
export function visible(text: string): string {
  const shown = text.replace(HIDDEN, '');
  return NOTHING_SEEN.test(shown) ? '' : shown;
}
