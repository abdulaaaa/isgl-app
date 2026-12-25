import { MAX_PHOTO_BYTES } from '../../shared/services';
import { pickPhoto, preloadPhotoTools, preparePhoto } from './photo';

const mockLaunch = jest.fn();
const mockManipulate = jest.fn();
jest.mock('./photoChunks', () => ({
  importImagePicker: async () => ({ launchImageLibraryAsync: mockLaunch }),
  importImageManipulator: async () => ({
    ImageManipulator: { manipulate: mockManipulate },
    SaveFormat: { JPEG: 'jpeg' },
  }),
}));

/** Base64 that decodes to exactly `bytes` bytes. */
const jpeg = (bytes: number) => btoa('a'.repeat(bytes));
const saves: { side: number; compress: number }[] = [];

/** `size` says how big the saved file is for a longest side and compression. */
function manipulator(size: (side: number, compress: number) => number) {
  mockManipulate.mockImplementation((_uri, { maxWidth }) => ({
    renderAsync: async () => ({
      saveAsync: async ({ compress }: { compress: number }) => {
        saves.push({ side: maxWidth, compress });
        return { uri: 'file://out.jpg', base64: jpeg(size(maxWidth, compress)) };
      },
      release: jest.fn(),
    }),
    release: jest.fn(),
  }));
}

beforeEach(() => {
  saves.length = 0;
  mockLaunch.mockReset();
  mockManipulate.mockReset();
});

describe('preparePhoto', () => {
  it('asks for at most 1600 px each way, which never enlarges, and saves a JPEG once', async () => {
    manipulator(() => 5000);
    await expect(preparePhoto('file://a.heic')).resolves.toBe(jpeg(5000));
    expect(mockManipulate).toHaveBeenCalledWith('file://a.heic', {
      maxWidth: 1600,
      maxHeight: 1600,
    });
    expect(saves).toHaveLength(1);
  });

  it('accepts a file of exactly the limit', async () => {
    manipulator(() => MAX_PHOTO_BYTES);
    await expect(preparePhoto('file://a.jpg')).resolves.toBe(jpeg(MAX_PHOTO_BYTES));
    expect(saves).toHaveLength(1);
  });

  it('lowers the quality, then the size, until it fits', async () => {
    manipulator((side, compress) =>
      side < 1600 && compress < 0.6 ? MAX_PHOTO_BYTES : MAX_PHOTO_BYTES + 1,
    );
    await expect(preparePhoto('file://big.jpg')).resolves.toBe(jpeg(MAX_PHOTO_BYTES));
    const sides = saves.map((s) => s.side);
    expect(sides).toEqual([...sides].sort((a, b) => b - a));
    expect(sides[0]).toBe(1600);
    expect(sides.at(-1)).toBeLessThan(1600);
    expect(saves[1]!.compress).toBeLessThan(saves[0]!.compress);
  });

  it('gives up if it never fits', async () => {
    manipulator(() => MAX_PHOTO_BYTES + 1);
    await expect(preparePhoto('file://huge.jpg')).rejects.toThrow();
    expect(saves.length).toBeLessThan(12);
  });

  it('refuses a result with no data', async () => {
    mockManipulate.mockImplementation(() => ({
      renderAsync: async () => ({ saveAsync: async () => ({ uri: 'x' }), release: jest.fn() }),
      release: jest.fn(),
    }));
    await expect(preparePhoto('file://a.jpg')).rejects.toThrow();
  });
});

describe('pickPhoto', () => {
  const asset = { uri: 'file://a.jpg', width: 10, height: 10 };

  it('asks for one image, unedited and without its details', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [asset] });
    await expect(pickPhoto()).resolves.toBe('file://a.jpg');
    expect(mockLaunch).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      allowsEditing: false,
      exif: false,
    });
  });

  it('answers null when cancelled', async () => {
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickPhoto()).resolves.toBeNull();
  });

  // Browsers only open a file chooser straight from the tap.
  it('opens the chooser at once when the picker is already loaded', async () => {
    await preloadPhotoTools();
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    const picking = pickPhoto();
    expect(mockLaunch).toHaveBeenCalledTimes(1);
    await picking;
  });
});
