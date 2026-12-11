// Wraps the app: shows a loading screen while records load, a friendly error screen if
// they can't, and a dismissible banner when a save fails.

import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { colors, minTouch } from '@/theme';

import { Icon } from './icon';
import { Button, Txt } from './ui';

export function AppGate({ children }: { children: ReactNode }) {
  const { status, loadError, retryLoad, switchToDemoData, notice, dismissNotice } = useApp();

  if (status === 'loading') {
    return (
      <SafeAreaView style={s.center} accessibilityLiveRegion="polite">
        <Icon name="logo" size={56} color={colors.primary} strokeWidth={2.2} />
        <Txt variant="h2">Paper Trail</Txt>
        <ActivityIndicator size="large" color={colors.primary} />
        <Txt color={colors.muted}>Loading your records…</Txt>
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={s.center}>
        <Icon name="warning" size={48} color={colors.warnText} strokeWidth={2.2} />
        <Txt variant="h1" style={s.text}>We couldn&apos;t load your records</Txt>
        <Txt style={s.text}>Check your internet connection and try again. Your records are safe.</Txt>
        <Button label="Try again" onPress={retryLoad} style={s.wide} />
        <Button label="Use example data for now" variant="secondary" onPress={switchToDemoData} style={s.wide} />
        {loadError ? <Txt variant="caption" color={colors.muted} style={s.text}>Details for the team: {loadError}</Txt> : null}
      </SafeAreaView>
    );
  }

  return (
    <View style={s.flex}>
      {children}
      {notice ? (
        <SafeAreaView edges={['top']} style={s.bannerWrap} pointerEvents="box-none">
          <View style={s.banner} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Icon name="warning" size={22} color={colors.warnText} strokeWidth={2.4} />
            <Txt variant="small" bold color={colors.warnText} style={s.flex}>{notice}</Txt>
            <Pressable
              onPress={dismissNotice}
              accessibilityRole="button"
              accessibilityLabel="Dismiss message"
              hitSlop={8}
              style={s.close}>
              <Icon name="close" size={20} color={colors.warnText} strokeWidth={2.6} />
            </Pressable>
          </View>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg },
  text: { textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  bannerWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  banner: {
    margin: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.warnBorder,
    backgroundColor: colors.warnBg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  close: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
});
