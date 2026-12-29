// Shown for an address the app doesn't have: a typing slip, or a link from an older version.
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '../../ui/form';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';

export default function NotFoundScreen() {
  return (
    <ScreenBackground sky>
      <View>
        <ScreenHeader
          title="Page not found"
          subtitle={'This link doesn\u2019t lead anywhere in the app. It may be old or mistyped.'}
        />
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Button label="See prayer times" onPress={() => router.replace('/')} />
          <Button
            kind="secondary"
            label="Open Services"
            onPress={() => router.replace('/access')}
          />
        </View>
      </View>
    </ScreenBackground>
  );
}
