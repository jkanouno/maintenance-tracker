import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { StoredImage } from '@/components/stored-image';
import { BackLink, Button, Card, Field, RowLink, Screen, Section, Txt } from '@/components/ui';
import { documentsFor, formatCost, recordsFor, useApp, warrantyFor } from '@/data/store';
import { daysUntil, formatDate, formatMonthYear } from '@/lib/dates';
import { colors } from '@/theme';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, properties, records, documents, reminders, completeReminder, deleteReminder } = useApp();
  const [query, setQuery] = useState('');

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const item = items.find((i) => i.id === id);
  if (!item) {
    return (
      <Screen header={<BackLink label="Home" onPress={back} />}>
        <Txt variant="h1">Item not found</Txt>
      </Screen>
    );
  }

  const property = properties.find((p) => p.id === item.propertyId);
  const history = recordsFor(records, item.id);
  const last = history[0];
  const warranty = warrantyFor(documents, item.id);
  // Everything else filed with this item (receipts, titles, older warranties).
  const otherDocs = documentsFor(documents, item.id).filter((d) => d.id !== warranty?.id);
  const itemReminders = reminders
    .filter((r) => r.itemId === item.id)
    .sort((a, b) => (a.due < b.due ? -1 : 1));

  const q = query.trim().toLowerCase();
  const shown = q
    ? history.filter((r) => `${formatDate(r.date)} ${r.work} ${r.vendor}`.toLowerCase().includes(q))
    : history;
  const total = history.reduce((sum, r) => sum + (r.cost ?? 0), 0);
  const firstYear = history.length ? history[history.length - 1].date.slice(0, 4) : null;

  async function shareHistory() {
    const lines = [
      `${item!.name} — service history`,
      property ? property.name : '',
      '',
      ...history.map((r) =>
        `${formatDate(r.date)}: ${r.work}${r.vendor ? ` (${r.vendor})` : ''}${r.cost !== null ? ` — ${formatCost(r.cost)}` : ''}${r.paidByWarranty ? ' [paid by warranty]' : ''}`,
      ),
      warranty ? `\nWarranty: ${warranty.detail}, until ${formatDate(warranty.expires!)}` : '',
      '\nShared from Paper Trail',
    ];
    const message = lines.filter((l, i) => l !== '' || i === 2).join('\n');
    try {
      await Share.share({ message });
    } catch {
      // Some desktop browsers have no share sheet. Copy the history instead.
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(message).catch(() => undefined);
        Alert.alert('History copied', 'The service history was copied so you can paste it into an email or message.');
      }
    }
  }

  const warrantySoon = warranty && daysUntil(warranty.expires!) <= 60;

  return (
    <Screen header={<BackLink label="Home" onPress={back} />}>
      <View style={s.titleBlock}>
        <View style={s.flex}>
          <Txt variant="h1">{item.name}</Txt>
          <Txt color={colors.muted}>{[property?.name, item.location].filter(Boolean).join(' · ')}</Txt>
        </View>
        <Pressable
          onPress={() => router.push(`/edit-item/${item.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.name}`}
          accessibilityHint="Rename, move to another group, or delete"
          style={({ pressed }) => [s.editButton, pressed && { opacity: 0.75 }]}>
          <Icon name="pencil" size={20} color={colors.primary} strokeWidth={2.4} />
          <Txt bold color={colors.primary}>Edit</Txt>
        </Pressable>
      </View>

      <Card>
        <Txt variant="caption" color={colors.muted}>Last serviced</Txt>
        {last ? (
          <>
            <Txt variant="h3">{formatDate(last.date)} — {last.work}</Txt>
            {last.vendor ? <Txt>by {last.vendor}</Txt> : null}
          </>
        ) : (
          <Txt bold>No service records yet</Txt>
        )}

      </Card>

      {warranty ? (
        <Pressable onPress={() => router.push(`/document/${warranty.id}`)} accessibilityRole="button" accessibilityHint="Opens the warranty" style={({ pressed }) => pressed && { opacity: 0.85 }}>
          <Card tone={warrantySoon ? 'warn' : 'ok'} style={s.warranty}>
            <Icon name={warrantySoon ? 'shieldAlert' : 'shieldCheck'} size={28} color={warrantySoon ? colors.warnText : colors.ok} strokeWidth={2.2} />
            <View style={s.flex}>
              <Txt bold color={warrantySoon ? colors.warnText : colors.ok}>
                {warrantySoon
                  ? `Warranty ends in ${daysUntil(warranty.expires!)} days`
                  : `Under warranty until ${formatMonthYear(warranty.expires!)}`}
              </Txt>
              <Txt variant="small">{warranty.detail}. Tap to see the warranty.</Txt>
            </View>
            <Icon name="chevronRight" size={22} strokeWidth={2.4} />
          </Card>
        </Pressable>
      ) : null}

      <Section title={`Add a record for ${item.name.toLowerCase()}`}>
        <View style={s.row}>
          <Button label="Scan invoice" icon="camera" style={s.flex} onPress={() => router.push({ pathname: '/scan', params: { itemId: item.id } })} />
          <Button label="Type it in" icon="pencil" variant="secondary" style={s.flex} onPress={() => router.push({ pathname: '/manual', params: { itemId: item.id } })} />
        </View>
      </Section>

      {itemReminders.length ? (
        <Section title="Reminders">
          {itemReminders.map((r) => {
            const days = daysUntil(r.due);
            return (
              <Card key={r.id} tone={days <= 0 ? 'warn' : 'plain'} style={s.reminder}>
                <View style={s.inline}>
                  <Icon name="clock" size={20} color={days <= 0 ? colors.warnText : colors.primary} strokeWidth={2.4} />
                  <Txt bold style={s.flex}>{r.label.replace(`${item.name}: `, '')}</Txt>
                </View>
                <Txt variant="small" color={days <= 0 ? colors.warnText : colors.muted}>
                  {days < 0 ? 'Overdue since' : days === 0 ? 'Due today,' : 'Due'} {formatDate(r.due)}
                </Txt>
                <View style={s.row}>
                  <Button label="Done" icon="check" variant="secondary" style={s.flex} accessibilityLabel={`Mark done: ${r.label}`}
                    onPress={() => completeReminder(r.id).catch(() => undefined)} />
                  <Button label="Remove" variant="danger" style={s.flex} accessibilityLabel={`Remove reminder: ${r.label}`}
                    onPress={() => deleteReminder(r.id).catch(() => undefined)} />
                </View>
              </Card>
            );
          })}
        </Section>
      ) : null}

      <Section title="Documents">
        {otherDocs.map((d) => (
          <RowLink key={d.id} title={d.title} subtitle={d.detail} onPress={() => router.push(`/document/${d.id}`)} />
        ))}
        <Button
          label={warranty || otherDocs.length ? 'Add another document' : 'Add a warranty or receipt'}
          icon="plus"
          variant="dashed"
          onPress={() => router.push({ pathname: '/add-document', params: { itemId: item.id } })}
        />
      </Section>

      <Section>
        <View style={s.titleRow}>
          <Txt variant="h2">Service history</Txt>
          {firstYear ? <Txt variant="small" color={colors.muted}>{formatCost(total)} since {firstYear}</Txt> : null}
        </View>
        {history.length ? (
          <Button label="Share this history" icon="share" variant="secondary" onPress={shareHistory} />
        ) : null}
        <Field
          label="Search this item's history"
          placeholder='Try "filter" or a company name'
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        <Txt variant="small" color={colors.muted} accessibilityLiveRegion="polite">
          {q
            ? shown.length === 0
              ? `No records match "${query.trim()}".`
              : `${shown.length} ${shown.length === 1 ? 'record matches' : 'records match'}.`
            : `Newest first · ${history.length} ${history.length === 1 ? 'record' : 'records'}`}
        </Txt>
        {shown.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => router.push(`/edit-record/${r.id}`)}
            accessibilityRole="button"
            accessibilityHint="Edit or delete this record"
            style={({ pressed }) => pressed && { opacity: 0.85 }}>
            <Card>
              <View style={s.titleRow}>
                <Txt variant="small" color={colors.muted}>{formatDate(r.date)}</Txt>
                <Txt variant="small" bold>{formatCost(r.cost)}</Txt>
              </View>
              <Txt bold>{r.work}</Txt>
              {r.vendor ? <Txt variant="small">{r.vendor}</Txt> : null}
              {r.paidByWarranty ? (
                <View style={s.tag}><Txt variant="caption" bold color={colors.ok}>Paid by warranty</Txt></View>
              ) : null}
              {r.photoUri ? (
                <StoredImage uri={r.photoUri} style={s.photo} zoomable accessibilityLabel={`Invoice photo for ${r.work}`} />
              ) : null}
              <View style={s.editHint}>
                <Icon name="pencil" size={16} color={colors.primary} strokeWidth={2.4} />
                <Txt variant="caption" bold color={colors.primary}>Edit</Txt>
              </View>
            </Card>
          </Pressable>
        ))}
      </Section>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  editHint: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 4 },
  titleBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reminder: { gap: 8 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  warranty: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tag: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 10, backgroundColor: colors.okBg },
  photo: { marginTop: 8, width: 120, height: 160, borderRadius: 8, borderWidth: 2, borderColor: colors.border },
});
