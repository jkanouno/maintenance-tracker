import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Screen, Txt } from '@/components/ui';
import { useApp } from '@/data/store';
import { askForNotifications, notificationsAllowed, notificationsSupported } from '@/services/notifications';
import { colors, textSizeOptions } from '@/theme';

export default function SettingsScreen() {
  const { textSize, setTextSize, mode, startOver } = useApp();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function reset() {
    setResetting(true);
    try {
      await startOver();
      AccessibilityInfo.announceForAccessibility(mode === 'cloud' ? 'Everything deleted. Back to the welcome screen.' : 'Example data restored.');
      router.dismissTo('/');
    } catch {
      setResetting(false); // the store shows a banner explaining why
    }
  }

  useEffect(() => {
    if (notificationsSupported) notificationsAllowed().then(setAllowed, () => setAllowed(false));
  }, []);

  return (
    <Screen edges={['top', 'bottom']} footer={<Button label="Done" onPress={() => router.back()} />}>
      <Txt variant="h1">Settings</Txt>

      <Card style={s.gap}>
        <Txt variant="h2">Text size</Txt>
        <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel="Text size">
          {textSizeOptions.map((o) => (
            <Chip key={o.id} label={o.label} selected={textSize === o.id} onPress={() => setTextSize(o.id)} />
          ))}
        </View>
        <View style={s.preview}>
          <Txt bold>Preview</Txt>
          <Txt>Furnace tune-up · Oct 6, 2026 · Brightside Heating &amp; Cooling</Txt>
        </View>
        <Txt variant="small" color={colors.muted}>
          Your phone&apos;s own text size setting also applies on top of this.
        </Txt>
      </Card>

      <Card style={s.gap}>
        <Txt variant="h2">Reminders</Txt>
        {!notificationsSupported ? (
          <Txt>Reminders show on the Home screen. Phone notifications need the Paper Trail app on your phone.</Txt>
        ) : allowed ? (
          <Txt>Notifications are on. Reminders arrive at 9 a.m. on the day they&apos;re due, and a week before a warranty ends.</Txt>
        ) : (
          <>
            <Txt>Notifications are off, so reminders only show on the Home screen.</Txt>
            <Button
              label="Turn on notifications"
              icon="clock"
              variant="secondary"
              onPress={async () => setAllowed(await askForNotifications())}
            />
            {allowed === false ? (
              <Txt variant="small" color={colors.muted}>
                If nothing happens, turn them on for Paper Trail (or Expo Go) in your phone&apos;s Settings.
              </Txt>
            ) : null}
          </>
        )}
      </Card>

      <Card style={s.gap}>
        <Txt variant="h2">Your records</Txt>
        <Txt>
          {mode === 'cloud'
            ? 'Saved online. Your records stay when you close the app.'
            : 'Demo mode: these are example records, and changes reset when the app restarts.'}
        </Txt>
      </Card>

      <Card style={s.gap}>
        <Txt variant="h2">Testing</Txt>
        <Txt>
          {mode === 'cloud'
            ? 'Start over deletes everything in this account (items, records, documents, reminders and photos) and goes back to the welcome screen.'
            : 'Start over puts the example records back the way they started.'}
        </Txt>
        {confirmingReset ? (
          <View style={s.gap}>
            <Txt bold color={colors.warnText}>
              {mode === 'cloud' ? "Delete everything and start over? This can't be undone." : 'Restore the example data?'}
            </Txt>
            <View style={s.row}>
              <Button label="Cancel" variant="secondary" style={s.flex} onPress={() => setConfirmingReset(false)} />
              <Button
                label={resetting ? 'Starting over…' : 'Yes, start over'}
                variant="danger"
                style={s.flex}
                disabled={resetting}
                onPress={reset}
              />
            </View>
          </View>
        ) : (
          <Button label="Start over" variant="danger" onPress={() => setConfirmingReset(true)} />
        )}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  gap: { gap: 12 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { padding: 12, borderRadius: 10, backgroundColor: colors.bg, gap: 4 },
});
