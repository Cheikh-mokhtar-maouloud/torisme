import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { prefetchOfflinePack } from '@/src/api';
import { I18nProvider, useI18n } from '@/src/i18n';
import { Intro } from '@/src/Intro';
import { SessionProvider } from '@/src/session';
import { C } from '@/src/ui';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = { anchor: '(tabs)' };

function Nav() {
  const { t } = useI18n();
  useEffect(() => {
    // Keep a fresh offline copy of the guide whenever the app starts with network
    prefetchOfflinePack();
  }, []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.sand },
        headerTintColor: C.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: C.sand },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="place/[id]" options={{ title: '' }} />
      <Stack.Screen name="experience/[id]" options={{ title: '' }} />
      <Stack.Screen name="itinerary/[id]" options={{ title: t('readyRoutes') }} />
      <Stack.Screen name="event/[id]" options={{ title: t('events') }} />
      <Stack.Screen name="trip-new" options={{ title: t('registerTrip') }} />
      <Stack.Screen name="roads" options={{ title: t('roads') }} />
      <Stack.Screen name="directory" options={{ title: '' }} />
      <Stack.Screen name="book" options={{ title: t('book') }} />
      <Stack.Screen name="planner" options={{ title: t('planner') }} />
      <Stack.Screen name="info" options={{ title: t('practicalInfo') }} />
      <Stack.Screen name="auth" options={{ title: t('account'), presentation: 'modal' }} />
      <Stack.Screen name="report" options={{ title: t('report') }} />
      <Stack.Screen name="passport" options={{ title: t('passport') }} />
      <Stack.Screen name="delete-account" options={{ title: t('deleteAccount') }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [intro, setIntro] = useState(true);
  const done = useCallback(() => setIntro(false), []);
  return (
    <I18nProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <View style={{ flex: 1 }}>
          <Nav />
          {intro && <Intro onDone={done} />}
        </View>
      </SessionProvider>
    </I18nProvider>
  );
}
