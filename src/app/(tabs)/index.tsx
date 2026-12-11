import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PropertyPicker } from '@/components/property-picker';
import { Button, Card, Field, RowLink, Screen, Section, TextLink, Txt } from '@/components/ui';
import { dueReminders, endingSoon, lastRecord, useApp } from '@/data/store';
import { daysUntil, formatDate, relativeWords } from '@/lib/dates';
import { colors, minTouch } from '@/theme';

export default function HomeScreen() {
  const { properties, items, records, documents, reminders, addItem, setUpHome, loadExampleData, completeReminder } = useApp();
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>(readCollapsed);
  const toggleGroup = (id: string) =>
    setCollapsed((cur) => {
      const next = cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id];
      saveCollapsed(next);
      return next;
    });
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPropertyId, setNewPropertyId] = useState(properties[0]?.id ?? '');
  // Groups load (or get created) after first render, so fall back to the first one.
  const groupId = properties.some((p) => p.id === newPropertyId) ? newPropertyId : properties[0]?.id ?? '';

  const warrantiesEnding = endingSoon(documents);
  const remindersDue = dueReminders(reminders);
  const itemName = (id?: string) => items.find((i) => i.id === id)?.name ?? '';

  async function saveNewItem() {
    if (!newName.trim() || busy) return;
    setBusy(true);
    try {
      const item = await addItem(newName, groupId);
      setNewName('');
      setAdding(false);
      router.push(`/item/${item.id}`);
    } catch {
      // the store shows a banner explaining why
    } finally {
      setBusy(false);
    }
  }

  async function firstRun(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch {
      // the store shows a banner explaining why
    } finally {
      setBusy(false);
    }
  }

  // A brand-new account has no groups yet: offer to set it up.
  if (properties.length === 0) {
    return (
      <Screen>
        <View style={s.brand}>
          <Icon name="logo" size={32} color={colors.primary} strokeWidth={2.4} />
          <Txt variant="h3">Paper Trail</Txt>
        </View>
        <Txt variant="h1">Welcome!</Txt>
        <Txt>
          Paper Trail keeps repair records, warranties and reminders for your home and vehicles, all in one place.
        </Txt>
        <Button label={busy ? 'Setting up…' : 'Set up my home'} icon="home" disabled={busy} onPress={() => firstRun(setUpHome)} />
        <Button
          label="Load example data (for testing)"
          variant="secondary"
          disabled={busy}
          onPress={() => firstRun(loadExampleData)}
        />
        <Txt variant="small" color={colors.muted}>
          Example data adds a sample home with a furnace, water heater, dryer, roof and car so you can try everything.
        </Txt>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={s.header}>
        <View style={s.brand}>
          <Icon name="logo" size={32} color={colors.primary} strokeWidth={2.4} />
          <Txt variant="h3">Paper Trail</Txt>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Settings and text size"
          style={({ pressed }) => [s.iconButton, pressed && { opacity: 0.75 }]}>
          <Icon name="settings" size={24} />
        </Pressable>
      </View>

      <Section>
        <Txt variant="h1">Just had a repair done?</Txt>
        <Pressable
          onPress={() => router.push('/scan')}
          accessibilityRole="button"
          accessibilityLabel="Scan an invoice"
          accessibilityHint="Opens the camera. Take a photo and we fill in the details."
          style={({ pressed }) => [s.scanCard, pressed && { opacity: 0.85 }]}>
          <View style={s.scanIcon}>
            <Icon name="camera" size={32} color={colors.primary} />
          </View>
          <View style={s.flex}>
            <Txt variant="h2" color={colors.onPrimary}>Scan an invoice</Txt>
            <Txt variant="small" color={colors.onPrimary}>Take a photo. We fill in the details.</Txt>
          </View>
        </Pressable>
        <TextLink label="No invoice? Type it in instead" onPress={() => router.push('/manual')} />
      </Section>

      <Section title="Needs your attention">
        {warrantiesEnding.length === 0 && remindersDue.length === 0 ? (
          <Txt color={colors.muted}>You&apos;re all caught up. Nothing is due soon.</Txt>
        ) : null}
        {warrantiesEnding.map((doc) => (
          <Pressable
            key={doc.id}
            onPress={() => router.push(`/document/${doc.id}`)}
            accessibilityRole="button"
            accessibilityHint="Opens the warranty"
            style={({ pressed }) => pressed && { opacity: 0.85 }}>
            <Card tone="warn" style={s.attention}>
              <Icon name="shieldAlert" size={28} color={colors.warnText} strokeWidth={2.2} />
              <View style={s.flex}>
                <Txt bold color={colors.warnText}>Warranty ends in {daysUntil(doc.expires!)} days</Txt>
                <Txt>
                  {itemName(doc.itemId)} — ends {formatDate(doc.expires!)}.
                  {doc.covers?.length ? ` Covers ${doc.covers.join(' and ').toLowerCase()}.` : ''}
                </Txt>
                <Txt bold color={colors.primary} style={s.underline}>See what&apos;s covered</Txt>
              </View>
            </Card>
          </Pressable>
        ))}
        {remindersDue.map((r) => {
          const days = daysUntil(r.due);
          return (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/item/${r.itemId}`)}
              accessibilityRole="button"
              style={({ pressed }) => pressed && { opacity: 0.85 }}>
              <Card style={s.attention}>
                <Icon name="clock" size={28} color={colors.primary} strokeWidth={2.2} />
                <View style={[s.flex, s.reminderBody]}>
                  <Txt bold>{r.label}</Txt>
                  <Txt>
                    {days < 0 ? `Was due ${relativeWords(r.due)}` : days === 0 ? 'Due today' : `Due ${relativeWords(r.due)}`}
                    {' '}({formatDate(r.due)}).
                  </Txt>
                  <Button
                    label="Mark done"
                    icon="check"
                    variant="secondary"
                    style={s.doneButton}
                    accessibilityLabel={`Mark done: ${r.label}`}
                    onPress={() => completeReminder(r.id).catch(() => undefined)}
                  />
                </View>
              </Card>
            </Pressable>
          );
        })}
      </Section>

      <Section>
        {/* The add button sits beside the heading, apart from the list, so it can't be
            mistaken for another item (peer review feedback). */}
        <View style={s.thingsHeader}>
          <Txt variant="h2">Your things</Txt>
          {!adding ? (
            <Button label="Add item" icon="plus" variant="secondary" style={s.addItemButton} onPress={() => setAdding(true)} accessibilityLabel="Add a new item" />
          ) : null}
        </View>
        {adding ? (
          <Card style={s.group}>
            <Txt variant="h3">New item</Txt>
            <Field label="Name of the new item" placeholder="For example, Dishwasher or Pickup truck" value={newName} onChangeText={setNewName} autoFocus />
            <PropertyPicker value={groupId} onChange={setNewPropertyId} />
            <View style={s.buttonRow}>
              <Button label="Cancel" variant="secondary" style={s.flex} onPress={() => { setAdding(false); setNewName(''); }} />
              <Button label={busy ? 'Adding…' : 'Add item'} style={s.flex} disabled={busy} onPress={saveNewItem} />
            </View>
          </Card>
        ) : null}
        {properties.map((property) => {
          const propertyItems = items.filter((i) => i.propertyId === property.id);
          if (propertyItems.length === 0) return null;
          const isCollapsed = collapsed.includes(property.id);
          const count = `${propertyItems.length} ${propertyItems.length === 1 ? 'item' : 'items'}`;
          return (
            <View key={property.id} style={s.group}>
              {/* Tap the group name to hide or show its items. */}
              <Pressable
                onPress={() => toggleGroup(property.id)}
                accessibilityRole="button"
                accessibilityLabel={`${property.name}, ${count}`}
                accessibilityState={{ expanded: !isCollapsed }}
                accessibilityHint={isCollapsed ? 'Shows these items' : 'Hides these items'}
                style={({ pressed }) => [s.groupHeader, pressed && { opacity: 0.75 }]}>
                <Icon name={isCollapsed ? 'chevronRight' : 'chevronDown'} size={22} color={colors.muted} strokeWidth={2.6} />
                <Txt variant="h3" color={colors.muted} style={s.flex}>{property.name}</Txt>
                {isCollapsed ? <Txt variant="small" color={colors.muted}>{count}</Txt> : null}
              </Pressable>
              {isCollapsed ? null : propertyItems.map((item) => {
                const last = lastRecord(records, item.id);
                return (
                  <RowLink
                    key={item.id}
                    title={item.name}
                    subtitle={last ? `${last.work} · ${formatDate(last.date)}` : 'No records yet'}
                    onPress={() => router.push(`/item/${item.id}`)}
                    accessibilityHint="Opens this item's service history"
                  />
                );
              })}
            </View>
          );
        })}
      </Section>
    </Screen>
  );
}

// Which groups are hidden is remembered on this device (not synced; it's just a view setting).
const COLLAPSED_KEY = 'paper-trail:collapsed-groups';

function readCollapsed(): string[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(COLLAPSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveCollapsed(ids: string[]) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable (e.g. private browsing): the setting just won't be remembered.
  }
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  underline: { textDecorationLine: 'underline' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.primary,
    minHeight: 96,
  },
  scanIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attention: { flexDirection: 'row', gap: 14 },
  group: { gap: 8 },
  buttonRow: { flexDirection: 'row', gap: 10 },
  reminderBody: { gap: 4 },
  doneButton: { alignSelf: 'flex-start', minHeight: 48, marginTop: 6, paddingHorizontal: 16 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  thingsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  addItemButton: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24 },
});
