import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { RecordForm } from '@/components/record-form';
import { BackLink, Button, Card, Screen, Txt } from '@/components/ui';
import { useApp } from '@/data/store';
import { formatDate } from '@/lib/dates';
import { colors } from '@/theme';

export default function EditRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { records, items, updateRecord, deleteRecord } = useApp();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const record = records.find((r) => r.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!record) {
    return (
      <Screen header={<BackLink label="Back" onPress={back} />}>
        <Txt variant="h1">Record not found</Txt>
        <Txt>It may have been deleted.</Txt>
      </Screen>
    );
  }

  const itemName = items.find((i) => i.id === record.itemId)?.name ?? 'item';

  async function remove() {
    setDeleting(true);
    try {
      await deleteRecord(record!.id);
      AccessibilityInfo.announceForAccessibility('Record deleted');
      back();
    } catch {
      setDeleting(false);
    }
  }

  return (
    <RecordForm
      key={record.id}
      mode="edit"
      header={<BackLink label={itemName} onPress={back} />}
      intro={<Txt variant="h1">Edit record</Txt>}
      initial={{
        itemId: record.itemId,
        vendor: record.vendor,
        date: record.date,
        cost: record.cost === null ? '' : record.cost.toFixed(2),
        work: record.work,
        photoUri: record.photoUri,
      }}
      submitLabel="Save changes"
      onSubmit={async (values) => {
        await updateRecord(record.id, values);
        back();
      }}
      extra={
        <View style={s.danger}>
          {confirmingDelete ? (
            <Card tone="warn" style={s.gap}>
              <Txt variant="h3" color={colors.warnText}>Delete this record?</Txt>
              <Txt>
                &ldquo;{record.work}&rdquo; on {formatDate(record.date)} will be removed from {itemName}&apos;s history.
                This can&apos;t be undone.
              </Txt>
              <View style={s.row}>
                <Button label="Keep it" variant="secondary" style={s.flex} onPress={() => setConfirmingDelete(false)} />
                <Button
                  label={deleting ? 'Deleting…' : 'Yes, delete'}
                  variant="danger"
                  icon="close"
                  style={s.flex}
                  disabled={deleting}
                  onPress={remove}
                />
              </View>
            </Card>
          ) : (
            <Button label="Delete this record" variant="danger" icon="close" onPress={() => setConfirmingDelete(true)} />
          )}
        </View>
      }
    />
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  danger: { marginTop: 16 },
});
