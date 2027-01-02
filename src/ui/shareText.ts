import { Platform, Share } from 'react-native';

type WebNavigator = {
  share?: (data: { text: string }) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
};

/**
 * Opens the phone's share menu. A computer, or a browser that won't open the menu, copies the text
 * instead. Rejects only when neither worked; closing the menu counts as shared.
 */
export async function shareText(text: string): Promise<'shared' | 'copied'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text });
    return 'shared';
  }
  const web = globalThis as {
    navigator?: WebNavigator;
    matchMedia?: (query: string) => { matches: boolean };
  };
  const touch = web.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (touch && web.navigator?.share) {
    try {
      await web.navigator.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  if (!web.navigator?.clipboard) throw new Error('no clipboard');
  await web.navigator.clipboard.writeText(text);
  return 'copied';
}
