import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useI18n } from '@/src/i18n';
import { C, TabIcon, type IconName } from '@/src/ui';

const tab = (icon: IconName) => ({ tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => <TabIcon name={icon} color={String(color)} focused={focused} /> });

export default function TabsLayout() {
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line },
        headerStyle: { backgroundColor: C.sand },
        headerShadowVisible: false,
        headerTintColor: C.ink,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('discover'), ...tab('compass-outline') }} />
      <Tabs.Screen name="map" options={{ title: t('map'), ...tab('map-outline') }} />
      <Tabs.Screen name="events" options={{ title: t('events'), ...tab('calendar-outline') }} />
      <Tabs.Screen name="experiences" options={{ title: t('experiences'), ...tab('sparkles-outline') }} />
      <Tabs.Screen name="safety" options={{ title: t('safety'), ...tab('shield-checkmark-outline') }} />
      <Tabs.Screen name="more" options={{ title: t('more'), ...tab('menu-outline') }} />
    </Tabs>
  );
}
