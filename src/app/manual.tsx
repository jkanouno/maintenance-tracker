import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { RecordForm } from '@/components/record-form';
import { BackLink, Txt } from '@/components/ui';
import { useApp } from '@/data/store';
import { todayISO } from '@/lib/dates';
import { colors } from '@/theme';

export default function ManualEntryScreen() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const { addRecord, items } = useApp();
  // Opened from an item's page (or "Type instead" while scanning for it): pre-select that item.
  const startItem = itemId && items.some((i) => i.id === itemId) ? itemId : null;
  return (
    <RecordForm
      mode="manual"
      header={<BackLink label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
      intro={
        <View style={{ gap: 6 }}>
          <Txt variant="h1">Add a record by hand</Txt>
          <Txt color={colors.muted}>Only the first two are needed. Fill in what you know — you can add more later.</Txt>
        </View>
      }
      initial={{ itemId: startItem, vendor: '', date: todayISO(), cost: '', work: '' }}
      submitLabel="Save record"
      onSubmit={async (values) => {
        const record = await addRecord(values);
        router.replace({ pathname: '/saved', params: { recordId: record.id } });
      }}
    />
  );
}
