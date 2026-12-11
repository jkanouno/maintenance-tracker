import { useLocalSearchParams } from 'expo-router';

import { DocumentForm } from '@/components/document-form';

export default function AddDocumentScreen() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  return <DocumentForm initialItemId={itemId} />;
}
