import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { ApiError, get } from './api';
import { useI18n } from './i18n';

export const C = {
  sand: '#f6efe3',
  sand2: '#ebdfc9',
  card: '#fffdf9',
  ink: '#2b2118',
  muted: '#7a6a58',
  accent: '#b5562b',
  ocean: '#0f6e6e',
  ok: '#2f7d4b',
  warn: '#b7791f',
  danger: '#b42318',
  line: '#e2d5bf',
};

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 18, color = C.ink }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={color} />
);

/** Loads a GET endpoint (with offline cache) and exposes loading / error / refresh. */
export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<(T & { offline?: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    setError(null);
    try {
      setData(await get<T>(path));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, loading, reload: load };
}

export function Screen({ children, onRefresh, refreshing = false, style }: { children: React.ReactNode; onRefresh?: () => void; refreshing?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.sand }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 40, gap: 12 }, style]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/** Press feedback: the element springs down slightly while pressed. */
function usePressScale(to = 0.97) {
  const v = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
  return {
    style,
    onPressIn: () => (v.value = withSpring(to, { damping: 15, stiffness: 300 })),
    onPressOut: () => (v.value = withSpring(1, { damping: 12, stiffness: 200 })),
  };
}

/**
 * Card that fades and slides in when it appears (staggered by `index` in lists)
 * and gently shrinks when pressed.
 */
export function Card({ children, style, onPress, index = 0 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; index?: number }) {
  const press = usePressScale();
  const entering = FadeInDown.delay(Math.min(index, 8) * 60).duration(380);
  if (!onPress) return <Animated.View entering={entering} style={[s.card, style]}>{children}</Animated.View>;
  return (
    <Animated.View entering={entering}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
        <Animated.View style={[s.card, style, press.style]}>{children}</Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Soft repeating pulse ring, used behind the SOS button. */
export function Pulse({ color, radius = 16 }: { color: string; radius?: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - v.value), transform: [{ scaleX: 1 + v.value * 0.06 }, { scaleY: 1 + v.value * 0.18 }] }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: radius }, st]} />;
}

/** Tab-bar icon that pops when its tab becomes active. */
export function TabIcon({ name, color, focused }: { name: IconName; color: string; focused: boolean }) {
  const v = useSharedValue(1);
  useEffect(() => {
    if (focused) v.value = withSpring(1.18, { damping: 6, stiffness: 260 }, () => (v.value = withSpring(1)));
  }, [focused, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
  return <Animated.View style={st}><Icon name={name} size={22} color={color} /></Animated.View>;
}

export const FadeView = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <Animated.View entering={FadeIn.duration(350)} style={style}>{children}</Animated.View>
);

export const H1 = ({ children }: { children: React.ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text style={s.h2}>{children}</Text>;
export const P = ({ children, muted, style }: { children: React.ReactNode; muted?: boolean; style?: object }) => (
  <Text style={[s.p, muted && { color: C.muted }, style]}>{children}</Text>
);

export const Row = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, style]}>{children}</View>
);

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  const press = usePressScale(0.92);
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.chip, active && { backgroundColor: C.accent, borderColor: C.accent }, press.style]}>
        {icon && <Icon name={icon} size={14} color={active ? '#fff' : C.ink} />}
        <Text style={{ color: active ? '#fff' : C.ink, fontSize: 13 }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Button({
  label, onPress, icon, tone = 'primary', disabled, style,
}: { label: string; onPress: () => void; icon?: IconName; tone?: 'primary' | 'ghost' | 'danger' | 'ok' | 'ocean'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = { primary: C.accent, ghost: C.card, danger: C.danger, ok: C.ok, ocean: C.ocean }[tone];
  const fg = tone === 'ghost' ? C.ink : '#fff';
  const press = usePressScale(0.95);
  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={style}>
      <Animated.View style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, tone === 'ghost' && { borderWidth: 1, borderColor: C.line }, press.style]}>
        {icon && <Icon name={icon} color={fg} />}
        <Text style={{ color: fg, fontWeight: '600' }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontWeight: '600', color: C.ink }}>{label}</Text>
      <TextInput placeholderTextColor={C.muted} {...props} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, props.style]} />
    </View>
  );
}

export function Stars({ value, onChange, size = 18 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <Row style={{ gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange?.(n)} disabled={!onChange}>
          <Icon name={n <= Math.round(value) ? 'star' : 'star-outline'} size={size} color={C.warn} />
        </Pressable>
      ))}
    </Row>
  );
}

/** Shows loading, error with retry, or the offline banner around content. */
export function State({ loading, error, offline, reload, children }: { loading: boolean; error: string | null; offline?: boolean; reload: () => void; children: React.ReactNode }) {
  const { t } = useI18n();
  if (loading) return <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} />;
  if (error)
    return (
      <Card style={{ alignItems: 'center', gap: 10 }}>
        <Icon name="cloud-offline-outline" size={28} color={C.muted} />
        <P muted>{error === 'offline' ? t('offline') : `${t('error')}: ${error}`}</P>
        <Button label={t('retry')} tone="ghost" onPress={reload} />
      </Card>
    );
  return (
    <>
      {offline && (
        <Animated.View entering={FadeInDown.duration(300)} style={s.offline}>
          <Icon name="cloud-offline-outline" color={C.warn} />
          <Text style={{ color: C.warn, flex: 1 }}>{t('offline')}</Text>
        </Animated.View>
      )}
      {children}
    </>
  );
}

export const Pill = ({ label, color = C.sand2, text = C.ink }: { label: string; color?: string; text?: string }) => (
  <View style={{ backgroundColor: color, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}>
    <Text style={{ color: text, fontSize: 12 }}>{label}</Text>
  </View>
);

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 14, gap: 6 },
  h1: { fontSize: 22, fontWeight: '800', color: C.ink },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink, marginTop: 6 },
  p: { fontSize: 15, lineHeight: 23, color: C.ink },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
  input: { borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fdf3dc', borderRadius: 10, padding: 10 },
});
