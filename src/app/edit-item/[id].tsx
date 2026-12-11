import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { PropertyPicker } from '@/components/property-picker';
import { BackLink, Button, Card, Field, Screen, Txt } from '@/components/ui';
import { documentsFor, recordsFor, useApp } from '@/data/store';
import { colors } from '@/theme';

export default function EditItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, records, reminders, documents, updateItem, deleteItem } = useApp();
  const item = items.find((i) => i.id === id);

  const [name, setName] = useState(item?.name ?? '');
  const [location, setLocation] = useState(item?.location ?? '');
  const [propertyId, setPropertyId] = useState(item?.propertyId ?? '');
  const [error, setError] = useState<string | undefined>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!item) {
    return (
      <Screen header={<BackLink label="Back" onPress={back} />}>
        <Txt variant="h1">Item not found</Txt>
        <Txt>It may have been deleted.</Txt>
      </Screen>
    );
  }

  const recordCount = recordsFor(records, item.id).length;
  const reminderCount = reminders.filter((r) => r.itemId === item.id).length;
  const documentCount = documentsFor(documents, item.id).length;

  async function save() {
    if (busy) return;
    if (!name.trim()) {
      setError('Type a name for this item.');
      AccessibilityInfo.announceForAccessibility('Type a name for this item.');
      return;
    }
    setBusy(true);
    try {
      await updateItem(item!.id, { name: name.trim(), location: location.trim() || undefined, propertyId });
      back();
    } catch {
      setBusy(false); // the store shows a banner explaining why
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      const deletedName = item!.name;
      await deleteItem(item!.id);
      AccessibilityInfo.announceForAccessibility(`${deletedName} deleted`);
      router.dismissTo('/');
    } catch {
      setBusy(false);
    }
  }

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const losing = [
    recordCount ? plural(recordCount, 'service record') : null,
    reminderCount ? plural(reminderCount, 'reminder') : null,
  ].filter(Boolean);

  return (
    <Screen
      header={<BackLink label={item.name} onPress={back} />}
      footer={<Button label={busy ? 'Saving…' : 'Save changes'} icon={busy ? undefined : 'check'} disabled={busy} onPress={save} />}>
      <Txt variant="h1">Edit item</Txt>

      <Field label="Name" value={name} onChangeText={(t) => { setName(t); setError(undefined); }} error={error} />
      <Field label="Where is it?" note="(optional)" placeholder="For example, Basement" value={location} onChangeText={setLocation} />
      <PropertyPicker value={propertyId} onChange={setPropertyId} />

      <View style={s.danger}>
        {confirmingDelete ? (
          <Card tone="warn" style={s.gap}>
            <Txt variant="h3" color={colors.warnText}>Delete {item.name}?</Txt>
            <Txt>
              {losing.length ? `This also deletes its ${losing.join(' and ')}. ` : ''}
              {documentCount ? `Its ${plural(documentCount, 'document')} will stay in Documents. ` : ''}
              This can&apos;t be undone.
            </Txt>
            <View style={s.row}>
              <Button label="Keep it" variant="secondary" style={s.flex} onPress={() => setConfirmingDelete(false)} />
              <Button label={`Yes, delete`} variant="danger" icon="close" style={s.flex} onPress={remove} />
            </View>
          </Card>
        ) : (
          <Button label="Delete this item" variant="danger" icon="close" onPress={() => setConfirmingDelete(true)} />
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  danger: { marginTop: 16 },
});
