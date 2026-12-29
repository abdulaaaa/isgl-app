import { MAX_PHOTO_BYTES } from '../../../shared/services';
import { ServiceError } from './store';

/** The app sends at most 1600. A small file can claim to be huge, and freeze whoever opens it. */
const MAX_SIDE = 4096;

const bad = () => new ServiceError('bad-photo');

/**
 * A JPEG without anything but its picture. Phones write the place and time into photos, and a file
 * can carry more after the picture ends, so only the parts needed to draw it are copied.
 */
export function cleanJpeg(base64: string): Buffer {
  const file = Buffer.from(base64, 'base64');
  if (file.length > MAX_PHOTO_BYTES || file.length < 4 || file.readUInt16BE(0) !== 0xffd8) {
    throw bad();
  }
  const parts = [file.subarray(0, 2)];
  let frame = false;
  let scan = false;
  let at = 2;
  while (at + 1 < file.length) {
    if (file[at] !== 0xff) throw bad();
    const marker = file[at + 1]!;
    if (marker === 0xff) {
      at += 1; // padding between sections
      continue;
    }
    if (marker === 0xd9) {
      if (!frame || !scan) throw bad();
      return Buffer.concat([...parts, file.subarray(at, at + 2)]);
    }
    if (at + 4 > file.length) throw bad();
    const length = file.readUInt16BE(at + 2);
    let end = at + 2 + length;
    if (length < 2 || end > file.length) throw bad();
    // C0 to CF describe the picture, apart from C4, C8 and CC.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 8) throw bad();
      const [height, width] = [file.readUInt16BE(at + 5), file.readUInt16BE(at + 7)];
      if (Math.min(height, width) < 1 || Math.max(height, width) > MAX_SIDE) throw bad();
      frame = true;
    }
    if (marker === 0xda) {
      scan = true;
      // The picture data runs to the next marker. FF 00 and FF D0 to D7 are part of it.
      while (end + 1 < file.length) {
        const next = file[end + 1]!;
        if (file[end] === 0xff && next !== 0 && !(next >= 0xd0 && next <= 0xd7)) break;
        end += 1;
      }
    }
    // E0 to EF and FE hold metadata and comments. EE says how the colours are stored.
    const metadata = (marker >= 0xe0 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (!metadata) parts.push(file.subarray(at, end));
    at = end;
  }
  throw bad();
}
