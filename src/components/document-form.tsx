import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { useApp } from '@/data/store';
import type { DocumentKind, PaperDocument } from '@/data/types';
import { addDays, formatDate, parseUserDate } from '@/lib/dates';
import { notificationsSupported, WARRANTY_NOTICE_DAYS } from '@/services/notifications';
import { colors } from '@/theme';

import { StoredImage } from './stored-image';
import { BackLink, Button, Checkbox, Chip, Field, Screen, Txt } from './ui';

const KINDS: { id: DocumentKind; label: string; example: string }[] = [
  { id: 'warranty', label: 'Warranty', example: 'For example, Dishwasher warranty' },
  { id: 'ownership', label: 'Proof of ownership', example: 'For example, Car title or Home deed' },
  { id: 'receipt', label: 'Receipt', example: 'For example, Dishwasher purchase receipt' },
];

/** The form behind "Add a document" and "Edit document". */
export function DocumentForm({ existing, initialItemId }: { existing?: PaperDocument; initialItemId?: string }) {
  const { items, addDocument, updateDocument } = useApp();

  const [kind, setKind] = useState<DocumentKind>(existing?.kind ?? 'warranty');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [itemId, setItemId] = useState<string | undefined>(existing ? existing.itemId : initialItemId || undefined);
  const [detail, setDetail] = useState(existing?.detail ?? '');
  const [expiresText, setExpiresText] = useState(existing?.expires ? formatDate(existing.expires) : '');
  const [coversText, setCoversText] = useState((existing?.covers ?? []).join('\n'));
  const [remind, setRemind] = useState(existing ? !!existing.remind : true);
  const [photo, setPhoto] = useState<string | undefined>(existing?.fileUri);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/documents'));
  const kindInfo = KINDS.find((k) => k.id === kind)!;
  const expires = expiresText.trim() ? parseUserDate(expiresText) : null;

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrors((e) => ({ ...e, photo: 'Camera access is off. You can choose a photo you already took instead.' }));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }

  async function save() {
    if (saving) return;
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Give the document a name.';
    if (kind === 'warranty' && expiresText.trim() && !expires) next.expires = 'Type a date like Jan 9, 2029.';
    setErrors(next);
    if (Object.keys(next).length) {
      AccessibilityInfo.announceForAccessibility(Object.values(next)[0]);
      return;
    }
    setSaving(true);
    try {
      const values = {
        kind,
        title: title.trim(),
        detail: detail.trim(),
        itemId,
        expires: kind === 'warranty' ? expires ?? undefined : undefined,
        covers: kind === 'warranty' ? coversText.split('\n').map((c) => c.trim()).filter(Boolean) : [],
        remind: kind === 'warranty' && !!expires && remind,
        fileUri: photo,
      };
      if (existing) {
        await updateDocument(existing.id, values);
        back();
      } else {
        const doc = await addDocument(values);
        router.replace(`/document/${doc.id}`);
      }
    } catch {
      setSaving(false); // the store shows a banner explaining why
    }
  }

  return (
    <Screen
      header={<BackLink label="Back" onPress={back} />}
      footer={<Button label={saving ? 'Saving…' : existing ? 'Save changes' : 'Save document'} icon={saving ? undefined : 'check'} onPress={save} disabled={saving} />}>
      <View style={s.gap6}>
        <Txt variant="h1">{existing ? 'Edit document' : 'Add a document'}</Txt>
        <Txt color={colors.muted}>Keep warranties, titles and receipts with the item they belong to.</Txt>
      </View>

      <View style={s.group} accessibilityRole="radiogroup" accessibilityLabel="What kind of document is it?">
        <Txt bold>What kind of document is it?</Txt>
        <View style={s.wrap}>
          {KINDS.map((k) => (
            <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
          ))}
        </View>
      </View>

      <Field label="Name" note="(needed)" placeholder={kindInfo.example} value={title} onChangeText={setTitle} error={errors.title} />

      <View style={s.group} accessibilityRole="radiogroup" accessibilityLabel="Which item is it for?">
        <Txt bold>Which item is it for?</Txt>
        <View style={s.wrap}>
          {items.map((item) => (
            <Chip key={item.id} label={item.name} selected={itemId === item.id} onPress={() => setItemId(item.id)} />
          ))}
          <Chip label="Not for one item" selected={!itemId} onPress={() => setItemId(undefined)} />
        </View>
      </View>

      {kind === 'warranty' ? (
        <>
          <Field
            label="When does it end?"
            note="(optional)"
            placeholder="Jan 9, 2029"
            hint="Look for an end date, or the purchase date plus the warranty length."
            value={expiresText}
            onChangeText={setExpiresText}
            error={errors.expires}
          />
          <Field
            label="What does it cover?"
            note="(optional)"
            hint="One thing per line, like the warranty describes it."
            placeholder={'Parts and labor\nLeaks from the tank'}
            value={coversText}
            onChangeText={setCoversText}
            multiline
          />
          {expires && notificationsSupported ? (
            <Checkbox
              label={`Remind me a week before it ends (${formatDate(addDays(expires, -WARRANTY_NOTICE_DAYS))})`}
              checked={remind}
              onChange={setRemind}
            />
          ) : null}
        </>
      ) : null}

      <Field label="Notes" note="(optional)" placeholder="For example, Parts only, or Bought at Home Depot" value={detail} onChangeText={setDetail} />

      <View style={s.group}>
        <Txt bold>Photo of the document <Txt color={colors.muted}>(optional)</Txt></Txt>
        {photo ? (
          <View style={s.photoRow}>
            <StoredImage uri={photo} bucket="documents" style={s.thumb} zoomable accessibilityLabel="Photo of the document" />
            <View style={[s.flex, s.group]}>
              <Txt variant="small" bold color={colors.ok}>Photo attached. It will be saved with this document.</Txt>
              <Button label="Remove photo" variant="secondary" onPress={() => setPhoto(undefined)} />
            </View>
          </View>
        ) : (
          <View style={s.row}>
            <Button label="Take photo" icon="camera" variant="dashed" onPress={takePhoto} style={s.flex} />
            <Button label="Choose photo" icon="image" variant="dashed" onPress={choosePhoto} style={s.flex} />
          </View>
        )}
        {errors.photo ? <Txt variant="small" bold color={colors.warnText}>{errors.photo}</Txt> : null}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap6: { gap: 6 },
  group: { gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 84, borderRadius: 6, borderWidth: 2, borderColor: colors.border },
});
