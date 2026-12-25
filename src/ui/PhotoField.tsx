import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, Text, View } from 'react-native';

import { Button } from './form';
import { forgetPhoto, pickPhoto, preloadPhotoTools, preparePhoto } from './photo';
import { tokens, useTheme } from './theme';

const PREVIEW = 160;
const UNUSABLE = 'We couldn\u2019t use that photo. Try another one.';

/** One photo from the library. The parent gets base64 JPEG, without a data: prefix. */
export function PhotoField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string | null;
  onChange: (base64: string | null) => void;
  error?: string | null;
}) {
  const { palette, type } = useTheme();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const mounted = useRef(true);
  // The photo arrives later, so it goes to whatever the parent passes by then.
  const change = useRef(onChange);

  useEffect(() => {
    change.current = onChange;
  });

  useEffect(() => {
    mounted.current = true;
    // If loading fails, a tap tries again.
    const done = () => {
      if (mounted.current) setReady(true);
    };
    preloadPhotoTools().then(done, done);
    return () => {
      mounted.current = false;
    };
  }, []);

  const choose = async () => {
    setBusy(true);
    setFailed(false);
    let uri: string | null = null;
    try {
      uri = await pickPhoto();
      if (uri !== null && mounted.current) {
        const photo = await preparePhoto(uri);
        if (mounted.current) change.current(photo);
      }
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (uri !== null) forgetPhoto(uri);
      if (mounted.current) setBusy(false);
    }
  };

  const shownError = failed ? UNUSABLE : error;
  const off = !ready || busy;
  const text = busy ? 'Preparing photo\u2026' : 'Choose a photo';
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.callout, { color: palette.ink }]}>{label}</Text>
      {value ? (
        <View style={{ alignItems: 'flex-start', gap: 4 }}>
          <Image
            accessible
            accessibilityRole="image"
            accessibilityLabel="Chosen photo"
            source={{ uri: `data:image/jpeg;base64,${value}` }}
            resizeMode="cover"
            style={{
              width: PREVIEW,
              height: PREVIEW,
              maxWidth: '100%',
              borderRadius: tokens.radii.md,
              borderWidth: 1,
              borderColor: palette.inkFaint,
              backgroundColor: palette.surface,
            }}
          />
          <Button kind="quiet" label="Remove photo" onPress={() => onChange(null)} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${text}, ${label}`}
          accessibilityHint={shownError ?? undefined}
          accessibilityState={{ disabled: off, busy }}
          disabled={off}
          onPress={() => void choose()}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 52,
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderRadius: tokens.radii.md,
            borderWidth: focused || shownError ? 2 : 1,
            borderColor: shownError ? palette.danger : focused ? palette.accent : palette.inkFaint,
            backgroundColor: palette.surface,
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
          }}
        >
          {busy ? <ActivityIndicator color={palette.accent} /> : null}
          <Text style={[type.body, { flexShrink: 1, color: palette.ink }]}>{text}</Text>
        </Pressable>
      )}
      {shownError ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
          {shownError}
        </Text>
      ) : null}
    </View>
  );
}
