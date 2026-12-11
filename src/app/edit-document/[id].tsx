import { router, useLocalSearchParams } from 'expo-router';

import { DocumentForm } from '@/components/document-form';
import { BackLink, Screen, Txt } from '@/components/ui';
import { useApp } from '@/data/store';

export default function EditDocumentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { documents } = useApp();
  const doc = documents.find((d) => d.id === id);

  if (!doc) {
    return (
      <Screen header={<BackLink label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/documents'))} />}>
        <Txt variant="h1">Document not found</Txt>
        <Txt>It may have been deleted.</Txt>
      </Screen>
    );
  }
  return <DocumentForm key={doc.id} existing={doc} />;
}
