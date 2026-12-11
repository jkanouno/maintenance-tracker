// Shows a photo that may be local (just taken / demo mode) or stored in a private
// Supabase bucket (a path like "<user id>/<file>.jpg", which needs a signed URL).
//
// It never shows an empty box: while loading there's a spinner, and if the photo can't
// be shown it says so and offers "Try again" (peer review: photos appeared blank).

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, StyleSheet, View, type ImageStyle, type StyleProp,
} from 'react-native';

import { isLocalUri } from '@/data/store';
import { photoUrl, type Bucket } from '@/services/api';
import { colors } from '@/theme';

import { Icon } from './icon';
import { Txt } from './ui';

type Props = {
  uri: string;
  bucket?: Bucket;
  style: StyleProp<ImageStyle>;
  accessibilityLabel: string;
  /** Tap to open the photo full screen. */
  zoomable?: boolean;
  resizeMode?: 'cover' | 'contain';
};

export function StoredImage({ uri, bucket = 'invoices', style, accessibilityLabel, zoomable, resizeMode = 'cover' }: Props) {
  const local = isLocalUri(uri);
  const [attempt, setAttempt] = useState(0);
  const [signed, setSigned] = useState<{ key: string; url: string } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${uri}#${attempt}`;

  useEffect(() => {
    if (local) return;
    let cancelled = false;
    photoUrl(uri, bucket).then(
      (url) => !cancelled && setSigned({ key, url }),
      () => !cancelled && setFailedKey(key),
    );
    return () => {
      cancelled = true;
    };
  }, [uri, bucket, local, key]);

  const source = local ? uri : signed?.key === key ? signed.url : null;
  const failed = failedKey === key;
  const flat = StyleSheet.flatten(style);
  const small = typeof flat?.width === 'number' && flat.width < 100;

  if (failed) {
    return (
      <View style={[style, s.box]} accessibilityLabel={`${accessibilityLabel}: couldn't be shown`}>
        <Icon name="image" size={small ? 20 : 28} color={colors.muted} />
        {small ? null : <Txt variant="caption" color={colors.muted} style={s.center}>Photo couldn&apos;t be shown</Txt>}
        <Pressable onPress={() => setAttempt((n) => n + 1)} accessibilityRole="button" hitSlop={8} style={s.retry}>
          <Txt variant="caption" bold color={colors.primary}>Try again</Txt>
        </Pressable>
      </View>
    );
  }

  if (!source) {
    return (
      <View style={[style, s.box]}>
        <ActivityIndicator color={colors.primary} accessibilityLabel="Loading photo" />
      </View>
    );
  }

  const image = (
    <Image
      key={key}
      source={{ uri: source }}
      style={style}
      resizeMode={resizeMode}
      accessibilityLabel={accessibilityLabel}
      onError={() => setFailedKey(key)}
    />
  );

  if (!zoomable) return image;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/photo', params: { uri, bucket } })}
      accessibilityRole="imagebutton"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens the photo full screen"
      style={({ pressed }) => pressed && { opacity: 0.85 }}>
      {image}
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.surface, padding: 4 },
  center: { textAlign: 'center' },
  retry: { minHeight: 32, justifyContent: 'center' },
});
