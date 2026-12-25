// Choosing a photo and shrinking it to a JPEG small enough to send.
import { MAX_PHOTO_BYTES } from '../../shared/services';
import { importImageManipulator, importImagePicker } from './photoChunks';

/** Tried in order until the file fits: less quality first, then a smaller picture. */
const STEPS = [
  { side: 1600, qualities: [0.8, 0.6, 0.45] },
  { side: 1200, qualities: [0.6, 0.45] },
  { side: 800, qualities: [0.6, 0.45] },
  { side: 640, qualities: [0.4] },
];

let picker: Awaited<ReturnType<typeof importImagePicker>> | undefined;
let manipulator: Awaited<ReturnType<typeof importImageManipulator>> | undefined;

const loadPicker = async () => (picker ??= await importImagePicker());
const loadManipulator = async () => (manipulator ??= await importImageManipulator());

/** Call on mount: a browser only opens the file chooser if nothing is awaited after the tap. */
export async function preloadPhotoTools(): Promise<void> {
  await Promise.all([loadPicker(), loadManipulator()]);
}

/** The chosen photo's address, or null when nothing was chosen. */
export async function pickPhoto(): Promise<string | null> {
  // No await when already loaded; see preloadPhotoTools.
  const { launchImageLibraryAsync } = picker ?? (await loadPicker());
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    exif: false,
  });
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

/** Browsers hold a blob address in memory until told otherwise. */
export function forgetPhoto(uri: string) {
  if (uri.startsWith('blob:')) URL.revokeObjectURL?.(uri);
}

const byteLength = (base64: string) =>
  Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);

/**
 * The photo as base64 JPEG of at most MAX_PHOTO_BYTES. Throws if it can't be read or made to fit.
 * Saving it afresh also leaves out where and when it was taken.
 */
export async function preparePhoto(uri: string): Promise<string> {
  const { ImageManipulator, SaveFormat } = await loadManipulator();
  for (const { side, qualities } of STEPS) {
    // These limits shrink a larger picture while reading it, and never enlarge a smaller one.
    const context = ImageManipulator.manipulate(uri, { maxWidth: side, maxHeight: side });
    const image = await context.renderAsync();
    try {
      for (const compress of qualities) {
        const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
        forgetPhoto(saved.uri);
        const base64 = saved.base64?.replace(/\s/g, '');
        if (!base64) throw new Error('no image data');
        if (byteLength(base64) <= MAX_PHOTO_BYTES) return base64;
      }
    } finally {
      image.release();
      context.release();
    }
  }
  throw new Error('photo too large');
}
