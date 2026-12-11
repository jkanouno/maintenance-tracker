import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { StoredImage } from '@/components/stored-image';
import { Txt } from '@/components/ui';
import type { Bucket } from '@/services/api';
import { colors, minTouch } from '@/theme';

/** Full-screen view of an invoice or document photo. */
export default function PhotoScreen() {
  const { uri, bucket } = useLocalSearchParams<{ uri: string; bucket?: Bucket }>();

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={s.bar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          style={({ pressed }) => [s.close, pressed && { opacity: 0.75 }]}>
          <Icon name="close" size={20} color={colors.onPrimary} strokeWidth={2.6} />
          <Txt bold color={colors.onPrimary}>Close</Txt>
        </Pressable>
      </View>
      {uri ? (
        <StoredImage uri={uri} bucket={bucket ?? 'invoices'} style={s.photo} resizeMode="contain" accessibilityLabel="Photo" />
      ) : (
        <Txt color={colors.onPrimary}>No photo to show.</Txt>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.dark },
  bar: { flexDirection: 'row', padding: 12 },
  close: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: minTouch,
    paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.darkPanel,
  },
  photo: { flex: 1, width: '100%', backgroundColor: colors.dark },
});
