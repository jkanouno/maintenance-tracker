import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, RowLink, Screen, Section, Txt } from '@/components/ui';
import { endingSoon, useApp } from '@/data/store';
import type { DocumentKind } from '@/data/types';
import { addDays, daysUntil, formatDate, formatMonthYear } from '@/lib/dates';
import { colors } from '@/theme';

type Filter = 'all' | DocumentKind;
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'warranty', label: 'Warranties' },
  { id: 'ownership', label: 'Ownership' },
  { id: 'receipt', label: 'Receipts' },
];

export default function DocumentsScreen() {
  const { documents, items, toggleDocumentReminder } = useApp();
  const [filter, setFilter] = useState<Filter>('all');

  const soon = endingSoon(documents);
  const showSoon = (filter === 'all' || filter === 'warranty') && soon.length > 0;
  const rest = documents.filter((d) => (filter === 'all' || d.kind === filter) && !soon.includes(d));
  const itemName = (id?: string) => items.find((i) => i.id === id)?.name;

  return (
    <Screen>
      <View style={s.gap4}>
        <View style={s.titleRow}>
          <Txt variant="h1">Documents</Txt>
          <Button label="Add" icon="plus" onPress={() => router.push('/add-document')} style={s.addButton} accessibilityLabel="Add a document" />
        </View>
        <Txt color={colors.muted}>Warranties, proof of ownership and receipts, kept with the item they belong to.</Txt>
      </View>

      <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel="Show">
        {FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </View>

      {showSoon ? (
        <Section title="Ending soon">
          {soon.map((doc) => {
            const remindOn = addDays(doc.expires!, -7);
            return (
              <Card key={doc.id} tone="warn" style={s.gap8}>
                <View style={s.inline}>
                  <Icon name="clock" size={22} color={colors.warnText} strokeWidth={2.4} />
                  <Txt bold color={colors.warnText}>
                    Ends in {daysUntil(doc.expires!)} days · {formatDate(doc.expires!)}
                  </Txt>
                </View>
                <Txt variant="h3">{doc.title}</Txt>
                {doc.covers?.length ? (
                  <View>
                    <Txt variant="caption" color={colors.muted}>What it covers</Txt>
                    {doc.covers.map((c) => (
                      <Txt key={c}>{'•'} {c}</Txt>
                    ))}
                  </View>
                ) : null}
                <View style={s.buttonRow}>
                  <Button
                    label={doc.remind ? 'Reminder set' : `Remind me ${formatDate(remindOn).replace(/, \d{4}$/, '')}`}
                    icon={doc.remind ? 'check' : 'clock'}
                    variant={doc.remind ? 'primary' : 'secondary'}
                    accessibilityState={{ selected: !!doc.remind }}
                    onPress={() => toggleDocumentReminder(doc.id).catch(() => undefined)}
                    style={s.flex}
                  />
                  <Button label="See details" variant="secondary" onPress={() => router.push(`/document/${doc.id}`)} style={s.flex} />
                </View>
              </Card>
            );
          })}
        </Section>
      ) : null}

      <Section title={filter === 'all' ? (showSoon ? 'Everything else' : 'All documents') : FILTERS.find((f) => f.id === filter)!.label}>
        {rest.length === 0 ? <Txt color={colors.muted}>Nothing here yet.</Txt> : null}
        {rest.map((doc) => {
          const parts = [
            itemName(doc.itemId),
            doc.detail,
            doc.expires ? (daysUntil(doc.expires) < 0 ? `Ended ${formatMonthYear(doc.expires)}` : `Until ${formatMonthYear(doc.expires)}`) : null,
          ].filter(Boolean);
          return (
            <RowLink
              key={doc.id}
              title={doc.title}
              subtitle={parts.join(' · ')}
              onPress={() => router.push(`/document/${doc.id}`)}
            />
          );
        })}
      </Section>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap4: { gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  addButton: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24 },
  gap8: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
