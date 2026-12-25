import { MAX_PHOTO_BYTES } from '../../../shared/services';
import { cleanJpeg } from './photo';
import { jpeg } from './testSetup.testutil';

const clean = (b: Buffer) => cleanJpeg(b.toString('base64'));
const bad = expect.objectContaining({ code: 'bad-photo' });

it('keeps the picture and drops where it was taken', () => {
  const out = clean(jpeg());
  expect(out.includes('SECRET')).toBe(false);
  for (const kept of ['table', 'frame', 'scan']) expect(out.includes(kept)).toBe(true);
  expect(out.subarray(-10)).toEqual(Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 0xff, 0xd9]));
});

it('drops anything hidden after the picture', () => {
  expect(clean(Buffer.concat([jpeg(), Buffer.from('SECRET')]))).toEqual(clean(jpeg()));
});

it('gives the same file when cleaned twice', () => {
  expect(clean(clean(jpeg()))).toEqual(clean(jpeg()));
});

it.each([
  ['a PNG', Buffer.from('89504e470d0a1a0a', 'hex')],
  ['a page', Buffer.from('<script>alert(1)</script>')],
  ['nothing', Buffer.alloc(0)],
  ['no picture', Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
  ['a cut-off file', jpeg().subarray(0, 40)],
  ['a file that never ends', jpeg().subarray(0, -2)],
  ['a page dressed as a JPEG', Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from('<html>')])],
  ['too large', Buffer.concat([jpeg(), Buffer.alloc(MAX_PHOTO_BYTES)])],
])('refuses %s', (_, file) => {
  expect(() => clean(file)).toThrow(bad);
});
