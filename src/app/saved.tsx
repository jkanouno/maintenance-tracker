import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { StoredImage } from '@/components/stored-image';
import { Button, Card, Chip, Screen, Txt } from '@/components/ui';
import { formatCost, useApp } from '@/data/store';
import { addMonths, formatDate } from '@/lib/dates';
import { colors } from '@/theme';

type Choice = '6m' | '1y' | 'none';

export default function SavedScreen() {
  const { recordId } = useLocalSearchParams<{ recordId: string }>();
  const { records, items, addReminder } = useApp();
  const [choice, setChoice] = useState<Choice>('1y');
  const [leaving, setLeaving] = useState(false);

  const record = records.find((r) => r.id === recordId);
  const item = items.find((i) => i.id === record?.itemId);

  if (!record || !item) {
    return (
      <Screen>
        <Txt variant="h1">Record saved</Txt>
        <Button label="Go home" onPress={() => router.dismissTo('/')} />
      </Screen>
    );
  }

  const options: { id: Choice; label: string; date?: string }[] = [
    { id: '6m', label: 'In 6 months', date: addMonths(record.date, 6) },
    { id: '1y', label: 'In 1 year', date: addMonths(record.date, 12) },
    { id: 'none', label: 'No thanks' },
  ];
  const picked = options.find((o) => o.id === choice)!;

  // The reminder is created when the person leaves this screen, whichever way they go.
  // If it can't be saved, they stay here (the banner says why) and can try again.
  async function leave(go: () => void) {
    if (leaving) return;
    setLeaving(true);
    try {
      if (picked.date) {
        await addReminder({
          itemId: item!.id,
          label: `${item!.name}: ${record!.work.toLowerCase()}`,
          due: picked.date,
          sourceRecordId: record!.id,
        });
      }
      go();
    } catch {
      setLeaving(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button
            label={`See ${item.name.toLowerCase()} history`}
            disabled={leaving}
            onPress={() => leave(() => router.dismissTo(`/item/${item.id}`))}
          />
          <View style={s.row}>
            <Button label="Scan another" variant="secondary" style={s.flex} disabled={leaving} onPress={() => leave(() => router.replace('/scan'))} />
            <Button label="Done" variant="secondary" style={s.flex} disabled={leaving} onPress={() => leave(() => router.dismissTo('/'))} />
          </View>
        </>
      }>
      <View style={s.hero} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Saved to ${item.name}`}>
        <View style={s.badge}>
          <Icon name="check" size={48} color={colors.onPrimary} strokeWidth={3} />
        </View>
        <Txt variant="h1" style={s.center}>Saved to {item.name}</Txt>
        <Txt color={colors.muted} style={s.center}>You can find it any time under Home · {item.name}.</Txt>
      </View>

      <Card style={s.summary}>
        <Detail label="What was done" value={record.work} />
        <Detail label="Who did it" value={record.vendor || 'Not entered'} />
        <View style={s.row}>
          <View style={s.flex}><Detail label="Date" value={formatDate(record.date)} /></View>
          <View style={s.flex}><Detail label="Cost" value={formatCost(record.cost)} /></View>
        </View>
        {record.photoUri ? (
          <View style={s.photoRow}>
            <StoredImage uri={record.photoUri} style={s.thumb} zoomable accessibilityLabel="Saved invoice photo" />
            <View style={s.flex}>
              <Txt bold color={colors.ok}>Photo saved</Txt>
              <Txt variant="small" color={colors.muted}>Tap it to check it, or find it later in {item.name.toLowerCase()} history.</Txt>
            </View>
          </View>
        ) : null}
      </Card>

      <Card style={s.summary}>
        <Txt variant="h3">Remind me to do this again?</Txt>
        <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel="Remind me to do this again?">
          {options.map((o) => (
            <Chip key={o.id} label={o.label} selected={choice === o.id} onPress={() => setChoice(o.id)} />
          ))}
        </View>
        <Txt variant="small" color={colors.muted} accessibilityLiveRegion="polite">
          {picked.date ? `We'll remind you around ${formatDate(picked.date)}.` : 'No reminder set. You can add one later.'}
        </Txt>
      </Card>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Txt variant="caption" color={colors.muted}>{label}</Txt>
      <Txt bold>{value}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hero: { alignItems: 'center', gap: 12, paddingTop: 24 },
  badge: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.ok, alignItems: 'center', justifyContent: 'center' },
  summary: { gap: 12 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 72, borderRadius: 6, borderWidth: 2, borderColor: colors.border },
});
