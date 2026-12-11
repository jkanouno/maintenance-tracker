import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
  useFonts,
} from '@expo-google-fonts/atkinson-hyperlegible';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppGate } from '@/components/app-gate';
import { AppProvider } from '@/data/store';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.primary, text: colors.ink },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <AppProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="dark" />
        {/* On a laptop browser, show the app at phone width in the middle of the page. */}
        <View style={styles.frame}>
          <AppGate>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="confirm" />
              <Stack.Screen name="saved" options={{ gestureEnabled: false }} />
              <Stack.Screen name="manual" />
              <Stack.Screen name="item/[id]" />
              <Stack.Screen name="edit-item/[id]" />
              <Stack.Screen name="document/[id]" />
              <Stack.Screen name="edit-record/[id]" />
              <Stack.Screen name="add-document" />
              <Stack.Screen name="edit-document/[id]" />
              <Stack.Screen name="photo" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
              <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
            </Stack>
          </AppGate>
        </View>
      </ThemeProvider>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  frame: Platform.select({
    web: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: colors.bg },
    default: { flex: 1 },
  }),
});
