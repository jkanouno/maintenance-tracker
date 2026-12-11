// The record form used by "Check the details" (after a scan), "Add a record by hand",
// and "Edit record". Only two things are required: which item, and what was done.

import * as ImagePicker from 'expo-image-picker';
import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { parseCost, useApp } from '@/data/store';
import type { ExtractedInvoice } from '@/data/types';
import { addDays, formatDate, parseUserDate, todayISO } from '@/lib/dates';
import { colors } from '@/theme';

import { PropertyPicker } from './property-picker';
import { StoredImage } from './stored-image';
import { Button, Checkbox, Chip, Field, Screen, Txt } from './ui';

export type RecordFormInitial = {
  itemId: string | null;
  vendor: string;
  date: string; // ISO
  cost: string;
  work: string;
  /** Existing photo: the scanned invoice, or the record's current photo when editing. */
  photoUri?: string;
};

export type RecordValues = {
  itemId: string;
  date: string;
  vendor: string;
  cost: number | null;
  work: string;
  photoUri?: string;
};

type Props = {
  mode: 'confirm' | 'manual' | 'edit';
  initial: RecordFormInitial;
  unsure?: ExtractedInvoice['unsure'];
  suggestedItemId?: string | null;
  header: ReactNode;
  intro: ReactNode;
  submitLabel: string;
  /** Saves the record. Throw to keep the user on this screen (the store shows why). */
  onSubmit: (values: RecordValues) => Promise<void>;
  /** Extra content under the fields, e.g. a delete button. */
  extra?: ReactNode;
};

const NEW_ITEM = '__new__';
const UNSURE_MESSAGE: Record<string, string> = {
  vendor: 'Please check: we could not read the company name clearly.',
  date: 'Please check: we could not read the date clearly.',
  cost: 'Please check: we could not read the total clearly.',
  work: 'Please check: this part was handwritten or hard to read.',
};

export function RecordForm({
  mode, initial, unsure = [], suggestedItemId, header, intro, submitLabel, onSubmit, extra,
}: Props) {
  const { items, properties, addItem } = useApp();
  const today = todayISO();

  const [itemId, setItemId] = useState<string | null>(initial.itemId);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPropertyId, setNewItemPropertyId] = useState(properties[0]?.id ?? '');
  const newItemGroupId = properties.some((p) => p.id === newItemPropertyId) ? newItemPropertyId : properties[0]?.id ?? '';
  const [vendor, setVendor] = useState(initial.vendor);
  const [dateText, setDateText] = useState(formatDate(initial.date));
  const [cost, setCost] = useState(initial.cost);
  const [work, setWork] = useState(initial.work);
  const [keepScan, setKeepScan] = useState(true);
  const [photo, setPhoto] = useState<string | undefined>(mode === 'confirm' ? undefined : initial.photoUri);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const quickDates = [
    { label: 'Today', iso: today },
    { label: 'Yesterday', iso: addDays(today, -1) },
    { label: 'Last week', iso: addDays(today, -7) },
  ];

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrors((e) => ({ ...e, photo: 'Camera access is off. You can choose a photo you already took instead.' }));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }

  async function submit() {
    if (saving) return;
    const next: Record<string, string> = {};
    if (!itemId) next.item = 'Choose which item was worked on.';
    if (itemId === NEW_ITEM && !newItemName.trim()) next.item = 'Type a name for the new item.';
    if (!work.trim()) next.work = 'Describe what was done. Your own words are fine.';
    const date = parseUserDate(dateText);
    if (!date) next.date = 'Type a date like Oct 6, 2026.';
    const costValue = parseCost(cost);
    if (cost.trim() && costValue === null) next.cost = 'Type the cost as a number, like 189.00.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      AccessibilityInfo.announceForAccessibility(Object.values(next)[0]);
      return;
    }

    setSaving(true);
    try {
      const finalItemId = itemId === NEW_ITEM ? (await addItem(newItemName, newItemGroupId)).id : itemId!;
      // A new item now exists; make a retry use it instead of creating a duplicate.
      if (itemId === NEW_ITEM) setItemId(finalItemId);
      await onSubmit({
        itemId: finalItemId,
        date: date!,
        vendor: vendor.trim(),
        cost: costValue,
        work: work.trim(),
        photoUri: mode === 'confirm' ? (keepScan ? initial.photoUri : undefined) : photo,
      });
    } catch {
      // The store already shows a banner explaining what went wrong.
    } finally {
      setSaving(false);
    }
  }

  const optional = mode === 'confirm' ? undefined : '(optional)';
  const needed = mode === 'confirm' ? undefined : '(needed)';

  return (
    <Screen
      header={header}
      footer={
        <Button
          label={saving ? 'Saving…' : submitLabel}
          icon={saving ? undefined : 'check'}
          onPress={submit}
          disabled={saving}
          accessibilityState={{ disabled: saving, busy: saving }}
        />
      }>
      {intro}

      <View style={s.group} accessibilityRole="radiogroup" accessibilityLabel="Which item was worked on?">
        <Txt bold>
          Which item was worked on?{needed ? <Txt color={colors.muted}> {needed}</Txt> : null}
        </Txt>
        <View style={s.wrap}>
          {items.map((item) => (
            <Chip
              key={item.id}
              label={item.id === suggestedItemId ? `${item.name} (best guess)` : item.name}
              selected={itemId === item.id}
              onPress={() => setItemId(item.id)}
            />
          ))}
        </View>
        {/* Adding an item is an action, not another choice, so it gets its own button
            instead of a chip that looks like an existing item (peer review feedback). */}
        {itemId === NEW_ITEM ? (
          <View style={[s.group, s.newItemBox]}>
            <Txt variant="h3">New item</Txt>
            <Field label="Name of the new item" placeholder="For example, Dishwasher" value={newItemName} onChangeText={setNewItemName} autoFocus />
            <PropertyPicker value={newItemGroupId} onChange={setNewItemPropertyId} />
            <Button label="Cancel new item" variant="secondary" onPress={() => setItemId(initial.itemId)} />
          </View>
        ) : (
          <Button label="It's not listed — add a new item" icon="plus" variant="secondary" onPress={() => setItemId(NEW_ITEM)} />
        )}
        {errors.item ? <Txt variant="small" bold color={colors.warnText}>{errors.item}</Txt> : null}
      </View>

      <Field
        label="What was done?"
        note={needed}
        hint={mode === 'manual' ? 'Your own words are fine, like "fixed the leak".' : undefined}
        warning={unsure.includes('work') ? UNSURE_MESSAGE.work : undefined}
        value={work}
        onChangeText={setWork}
        multiline
        error={errors.work}
      />

      <View style={s.group}>
        {mode === 'manual' ? (
          <View style={s.group}>
            <Txt bold>When?</Txt>
            <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel="Quick dates">
              {quickDates.map((q) => (
                <Chip key={q.label} label={q.label} selected={parseUserDate(dateText) === q.iso} onPress={() => setDateText(formatDate(q.iso))} />
              ))}
            </View>
          </View>
        ) : null}
        <Field
          label={mode === 'manual' ? 'Or type a date' : 'Date'}
          warning={unsure.includes('date') ? UNSURE_MESSAGE.date : undefined}
          value={dateText}
          onChangeText={setDateText}
          placeholder="Oct 6, 2026"
          error={errors.date}
        />
      </View>

      <Field
        label="Who did the work?"
        note={optional}
        placeholder={mode === 'confirm' ? undefined : 'A company, a person, or "I did it"'}
        warning={unsure.includes('vendor') ? UNSURE_MESSAGE.vendor : undefined}
        value={vendor}
        onChangeText={setVendor}
        autoComplete="organization"
      />

      <Field
        label={mode === 'confirm' ? 'Total cost' : 'Cost'}
        note={optional}
        placeholder="$0.00"
        keyboardType="decimal-pad"
        warning={unsure.includes('cost') ? UNSURE_MESSAGE.cost : undefined}
        value={cost}
        onChangeText={setCost}
        error={errors.cost}
      />

      {mode === 'confirm' ? (
        initial.photoUri ? (
          <Checkbox label="Keep the invoice photo with this record" checked={keepScan} onChange={setKeepScan} />
        ) : null
      ) : (
        <View style={s.group}>
          <Txt bold>Photo of the invoice or receipt <Txt color={colors.muted}>(optional)</Txt></Txt>
          {photo ? (
            <View style={s.photoRow}>
              <StoredImage uri={photo} style={s.thumb} zoomable accessibilityLabel="Photo attached to this record" />
              <View style={[s.flex, s.group]}>
                <Txt variant="small" bold color={colors.ok}>Photo attached. It will be saved with this record.</Txt>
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
      )}

      {extra}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 84, borderRadius: 6, borderWidth: 2, borderColor: colors.border },
  newItemBox: { padding: 14, borderRadius: 14, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surface },
});
