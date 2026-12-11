import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Button, Txt } from '@/components/ui';
import { useApp } from '@/data/store';
import { colors, minTouch } from '@/theme';

export default function ScanScreen() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const { startCapture } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);

  function goToConfirm(uri: string) {
    startCapture(uri, itemId);
    router.replace('/confirm');
  }

  async function takePhoto() {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.6 });
      if (photo?.uri) goToConfirm(photo.uri);
    } finally {
      setBusy(false);
    }
  }

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled) goToConfirm(result.assets[0].uri);
  }

  const typeInstead = () => router.replace({ pathname: '/manual', params: itemId ? { itemId } : {} });

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={s.topBar}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={({ pressed }) => [s.pill, pressed && s.pressed]}>
          <Icon name="close" size={20} color={colors.onPrimary} strokeWidth={2.6} />
          <Txt bold color={colors.onPrimary}>Cancel</Txt>
        </Pressable>
        <Txt variant="h3" color={colors.onPrimary}>Scan invoice</Txt>
        {/* Browsers can't control the flashlight, so the switch is phone-only. */}
        {permission?.granted && Platform.OS !== 'web' ? (
          <Pressable
            onPress={() => setTorch((t) => !t)}
            accessibilityRole="switch"
            accessibilityLabel="Flashlight"
            accessibilityState={{ checked: torch }}
            style={({ pressed }) => [s.pill, torch && s.pillOn, pressed && s.pressed]}>
            <Icon name="bolt" size={20} color={torch ? colors.ink : colors.onPrimary} strokeWidth={2.4} />
            <Txt bold color={torch ? colors.ink : colors.onPrimary}>{torch ? 'Light on' : 'Light off'}</Txt>
          </Pressable>
        ) : (
          <View style={s.pillSpacer} />
        )}
      </View>

      {!permission ? (
        <View style={s.centered}>
          <ActivityIndicator color={colors.onPrimary} size="large" />
        </View>
      ) : !permission.granted ? (
        <View style={s.permission}>
          <Icon name="camera" size={56} color={colors.onPrimary} />
          <Txt variant="h2" color={colors.onPrimary} style={s.center}>Paper Trail needs your camera to scan invoices</Txt>
          <Txt color={colors.onPrimary} style={s.center}>
            Photos stay with your records. You can also choose a photo you already took, or type the details in.
          </Txt>
          {permission.canAskAgain ? (
            <Button label="Allow camera" icon="camera" onPress={requestPermission} style={s.wide} />
          ) : (
            <Txt bold color={colors.highlight} style={s.center}>
              Camera access is turned off. You can turn it on in your phone&apos;s Settings.
            </Txt>
          )}
          <Button label="Choose a photo instead" icon="image" variant="secondary" onPress={choosePhoto} style={s.wide} />
          <Button label="Type it in instead" icon="pencil" variant="secondary" onPress={typeInstead} style={s.wide} />
        </View>
      ) : (
        <>
          <Txt bold color={colors.onPrimary} style={[s.center, s.instructions]}>
            Fit the whole invoice inside the frame
          </Txt>
          <View style={s.viewfinder}>
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              onCameraReady={() => setReady(true)}
              accessible={false}
            />
            <View style={[s.corner, s.cornerTL]} />
            <View style={[s.corner, s.cornerTR]} />
            <View style={[s.corner, s.cornerBL]} />
            <View style={[s.corner, s.cornerBR]} />
            <View style={s.status} accessibilityLiveRegion="polite">
              {ready ? <Icon name="check" size={18} color={colors.ok} strokeWidth={3} /> : <ActivityIndicator size="small" color={colors.ink} />}
              <Txt variant="small" bold>{busy ? 'Taking photo…' : ready ? 'Ready. Hold still and tap Take photo.' : 'Starting camera…'}</Txt>
            </View>
          </View>

          <View style={s.controls}>
            <SideButton icon="image" label="Choose photo" onPress={choosePhoto} />
            <Pressable
              onPress={takePhoto}
              disabled={!ready || busy}
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              accessibilityState={{ disabled: !ready || busy }}
              style={({ pressed }) => [s.shutterWrap, pressed && s.pressed]}>
              <View style={s.shutterOuter}>
                <View style={[s.shutterInner, (!ready || busy) && s.shutterDisabled]} />
              </View>
              <Txt variant="small" bold color={colors.onPrimary}>Take photo</Txt>
            </Pressable>
            <SideButton icon="pencil" label="Type instead" onPress={typeInstead} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function SideButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.side, pressed && s.pressed]}>
      <View style={s.sideIcon}>
        <Icon name={icon} size={26} color={colors.onPrimary} />
      </View>
      <Txt variant="small" color={colors.onPrimary} style={s.center}>{label}</Txt>
    </Pressable>
  );
}

const CORNER = 44;
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.dark },
  pressed: { opacity: 0.75 },
  center: { textAlign: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: minTouch,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: colors.darkPanel,
  },
  pillOn: { backgroundColor: colors.highlight },
  pillSpacer: { width: 96 },
  instructions: { marginHorizontal: 24, marginVertical: 12 },
  viewfinder: { flex: 1, marginHorizontal: 20, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.darkSurface },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.highlight },
  cornerTL: { left: 24, top: 24, borderLeftWidth: 5, borderTopWidth: 5, borderTopLeftRadius: 10 },
  cornerTR: { right: 24, top: 24, borderRightWidth: 5, borderTopWidth: 5, borderTopRightRadius: 10 },
  cornerBL: { left: 24, bottom: 64, borderLeftWidth: 5, borderBottomWidth: 5, borderBottomLeftRadius: 10 },
  cornerBR: { right: 24, bottom: 64, borderRightWidth: 5, borderBottomWidth: 5, borderBottomRightRadius: 10 },
  status: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.surface,
    maxWidth: '92%',
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 12, paddingVertical: 20 },
  side: { alignItems: 'center', gap: 6, minWidth: 88, minHeight: 72 },
  sideIcon: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.darkPanel, alignItems: 'center', justifyContent: 'center' },
  shutterWrap: { alignItems: 'center', gap: 8 },
  shutterOuter: { width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: colors.onPrimary, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.onPrimary },
  shutterDisabled: { opacity: 0.4 },
  permission: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  wide: { alignSelf: 'stretch' },
});
