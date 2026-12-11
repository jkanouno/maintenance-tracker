import { router } from 'expo-router';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

import { RecordForm } from '@/components/record-form';
import { BackLink, Button, Screen, Txt } from '@/components/ui';
import { useApp } from '@/data/store';
import { todayISO } from '@/lib/dates';
import { colors } from '@/theme';

export default function ConfirmScreen() {
  const { pending, clearCapture, addRecord, items } = useApp();

  const retake = () => {
    clearCapture();
    router.replace('/scan');
  };
  const header = <BackLink label="Retake photo" onPress={retake} />;

  if (!pending) {
    return (
      <Screen header={<BackLink label="Home" onPress={() => router.replace('/')} />}>
        <Txt variant="h1">No invoice to check</Txt>
        <Txt>Scan an invoice first, then you can check the details here.</Txt>
        <Button label="Scan an invoice" icon="camera" onPress={() => router.replace('/scan')} />
      </Screen>
    );
  }

  const thumb = <Image source={{ uri: pending.photoUri }} style={s.thumb} accessibilityLabel="Your invoice photo" />;

  if (pending.status === 'reading') {
    return (
      <Screen header={header}>
        <View style={s.reading} accessibilityLiveRegion="polite">
          {thumb}
          <ActivityIndicator size="large" color={colors.primary} />
          <Txt variant="h2">Reading your invoice…</Txt>
          <Txt color={colors.muted}>This takes a few seconds.</Txt>
        </View>
      </Screen>
    );
  }

  if (pending.status === 'failed' || !pending.result) {
    return (
      <Screen header={header}>
        <Txt variant="h1">We couldn&apos;t read this photo</Txt>
        <Txt>{failureAdvice(pending.error)}</Txt>
        <Button label="Try again" icon="camera" onPress={retake} />
        <Button label="Type it in instead" icon="pencil" variant="secondary" onPress={() => router.replace({ pathname: '/manual', params: pending.itemIdHint ? { itemId: pending.itemIdHint } : {} })} />
        {pending.error ? (
          <Txt variant="caption" color={colors.muted}>Details for the team: {pending.error}</Txt>
        ) : null}
      </Screen>
    );
  }

  const r = pending.result;
  const { scanId, photoPath } = pending;
  return (
    <RecordForm
      key={pending.photoUri}
      mode="confirm"
      header={header}
      intro={
        <View style={s.intro}>
          {thumb}
          <View style={s.flex}>
            <Txt variant="h1">Check the details</Txt>
            <Txt color={colors.muted}>We read these from your photo. Change anything that looks wrong.</Txt>
          </View>
        </View>
      }
      initial={{
        itemId: r.suggestedItemId && items.some((i) => i.id === r.suggestedItemId) ? r.suggestedItemId : null,
        vendor: r.vendor,
        date: r.date || todayISO(),
        cost: r.cost,
        work: r.work,
        // Backend: the already-uploaded copy. Demo: the photo on the phone.
        photoUri: photoPath ?? pending.photoUri,
      }}
      unsure={r.unsure}
      suggestedItemId={r.suggestedItemId}
      submitLabel="Looks good — save"
      onSubmit={async (values) => {
        const record = await addRecord({ ...values, scanId });
        clearCapture();
        router.replace({ pathname: '/saved', params: { recordId: record.id } });
      }}
    />
  );
}

/** Plain-language advice: only blame the photo when the problem really was the photo. */
function failureAdvice(error?: string): string {
  const e = (error ?? '').toLowerCase();
  if (/scan limit/.test(e)) {
    return "You've reached today's scan limit. You can type the details in for now, or scan again tomorrow.";
  }
  if (/network|fetch|offline|timed out|timeout/.test(e)) {
    return "We couldn't reach Paper Trail. Check your internet connection and try again, or type the details in.";
  }
  if (/sign-?in|signin|auth|jwt|disabled|not configured|credentials/.test(e)) {
    return 'Something is wrong on our end, not with your photo. You can type the details in for now.';
  }
  return 'Try again with the whole invoice in the frame and good light, or type the details in.';
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  intro: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  thumb: { width: 64, height: 84, borderRadius: 6, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  reading: { alignItems: 'center', gap: 16, paddingTop: 40 },
});
