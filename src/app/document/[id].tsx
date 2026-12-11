import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { StoredImage } from '@/components/stored-image';
import { BackLink, Button, Card, RowLink, Screen, Section, Txt } from '@/components/ui';
import { ENDING_SOON_DAYS, useApp } from '@/data/store';
import type { DocumentKind } from '@/data/types';
import { addDays, daysUntil, formatDate, relativeWords } from '@/lib/dates';
import { notificationsSupported, WARRANTY_NOTICE_DAYS } from '@/services/notifications';
import { colors } from '@/theme';

const KIND_LABEL: Record<DocumentKind, string> = {
  warranty: 'Warranty',
  ownership: 'Proof of ownership',
  receipt: 'Receipt',
};

export default function DocumentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { documents, items, toggleDocumentReminder, deleteDocument } = useApp();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const doc = documents.find((d) => d.id === id);
  const item = items.find((i) => i.id === doc?.itemId);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/documents'));

  if (!doc) {
    return (
      <Screen header={<BackLink label="Back" onPress={back} />}>
        <Txt variant="h1">Document not found</Txt>
      </Screen>
    );
  }

  const days = doc.expires ? daysUntil(doc.expires) : null;
  const ended = days !== null && days < 0;
  const soon = days !== null && days >= 0 && days <= ENDING_SOON_DAYS;
  const remindOn = doc.expires ? addDays(doc.expires, -WARRANTY_NOTICE_DAYS) : null;

  async function remove() {
    setDeleting(true);
    try {
      await deleteDocument(doc!.id);
      AccessibilityInfo.announceForAccessibility('Document deleted');
      back();
    } catch {
      setDeleting(false);
    }
  }

  return (
    <Screen header={<BackLink label="Back" onPress={back} />}>
      <View style={s.titleBlock}>
        <View style={[s.flex, s.gap4]}>
          <Txt variant="caption" bold color={colors.muted}>{KIND_LABEL[doc.kind].toUpperCase()}</Txt>
          <Txt variant="h1">{doc.title}</Txt>
          {doc.detail ? <Txt color={colors.muted}>{doc.detail}</Txt> : null}
        </View>
        <Button label="Edit" icon="pencil" variant="secondary" style={s.editButton} accessibilityLabel={`Edit ${doc.title}`}
          onPress={() => router.push(`/edit-document/${doc.id}`)} />
      </View>

      {doc.expires ? (
        <Card tone={ended || soon ? 'warn' : 'ok'} style={s.status}>
          <Icon
            name={ended || soon ? 'shieldAlert' : 'shieldCheck'}
            size={28}
            color={ended || soon ? colors.warnText : colors.ok}
            strokeWidth={2.2}
          />
          <View style={s.flex}>
            <Txt bold color={ended || soon ? colors.warnText : colors.ok}>
              {ended ? 'This warranty has ended' : soon ? `Ends in ${days} days` : 'Covered'}
            </Txt>
            <Txt>
              {ended
                ? `Ended ${formatDate(doc.expires)}.`
                : soon
                  ? `Last day of coverage: ${formatDate(doc.expires)}.`
                  : `Until ${formatDate(doc.expires)} (${relativeWords(doc.expires)}).`}
            </Txt>
          </View>
        </Card>
      ) : null}

      {doc.covers?.length ? (
        <Section title="What it covers">
          <Card style={s.gap4}>
            {doc.covers.map((c) => (
              <View key={c} style={s.inline}>
                <Icon name="check" size={20} color={colors.ok} strokeWidth={3} />
                <Txt style={s.flex}>{c}</Txt>
              </View>
            ))}
          </Card>
          <Txt variant="small" color={colors.muted}>
            Check the full warranty terms before a repair. Coverage can depend on who does the work.
          </Txt>
        </Section>
      ) : null}

      {doc.fileUri ? (
        <StoredImage uri={doc.fileUri} bucket="documents" style={s.photo} zoomable resizeMode="contain" accessibilityLabel={`Photo of ${doc.title}`} />
      ) : null}

      {doc.expires && !ended && remindOn && notificationsSupported ? (
        <Button
          label={doc.remind ? `Reminder set for ${formatDate(remindOn)}` : `Remind me a week before (${formatDate(remindOn)})`}
          icon={doc.remind ? 'check' : 'clock'}
          variant={doc.remind ? 'primary' : 'secondary'}
          accessibilityState={{ selected: !!doc.remind }}
          onPress={() => toggleDocumentReminder(doc.id).catch(() => undefined)}
        />
      ) : null}

      {item ? (
        <Section title="Belongs to">
          <RowLink
            title={item.name}
            subtitle="See this item's service history"
            // If we came from the item's page, go back to it instead of stacking another copy.
            onPress={() => router.dismissTo(`/item/${item.id}`)}
          />
        </Section>
      ) : null}

      <View style={s.danger}>
        {confirmingDelete ? (
          <Card tone="warn" style={s.gap10}>
            <Txt variant="h3" color={colors.warnText}>Delete {doc.title}?</Txt>
            <Txt>This removes it from Documents. This can&apos;t be undone.</Txt>
            <View style={s.row}>
              <Button label="Keep it" variant="secondary" style={s.flex} onPress={() => setConfirmingDelete(false)} />
              <Button label={deleting ? 'Deleting…' : 'Yes, delete'} variant="danger" icon="close" style={s.flex} disabled={deleting} onPress={remove} />
            </View>
          </Card>
        ) : (
          <Button label="Delete this document" variant="danger" icon="close" onPress={() => setConfirmingDelete(true)} />
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap4: { gap: 4 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gap10: { gap: 10 },
  titleBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  editButton: { minHeight: 48, paddingHorizontal: 14, borderRadius: 24 },
  row: { flexDirection: 'row', gap: 10 },
  danger: { marginTop: 8 },
  photo: { width: '100%', height: 260, borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, },
});
