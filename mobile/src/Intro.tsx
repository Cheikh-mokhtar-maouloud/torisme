import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { C } from './ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Animated intro that takes over from the native splash screen (same background and logo, so the
 * hand-off is seamless): the logo rises like the sun, the name slides in, then everything fades out.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const logo = useSharedValue(0);
  const title = useSharedValue(0);
  const out = useSharedValue(1);

  useEffect(() => {
    logo.value = withSpring(1, { damping: 12, stiffness: 90 });
    title.value = withDelay(350, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    out.value = withDelay(
      1500,
      withSequence(withTiming(1, { duration: 0 }), withTiming(0, { duration: 400 }, (finished) => {
        if (finished) scheduleOnRN(onDone);
      }))
    );
  }, [logo, title, out, onDone]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logo.value,
    transform: [{ translateY: (1 - logo.value) * 40 }, { scale: 0.85 + logo.value * 0.15 }],
  }));
  const titleStyle = useAnimatedStyle(() => ({ opacity: title.value, transform: [{ translateY: (1 - title.value) * 16 }] }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: out.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.bg, fadeStyle]} onLayout={() => SplashScreen.hideAsync().catch(() => {})}>
      <Animated.View style={logoStyle}>
        <Image source={require('../assets/images/splash-icon.png')} style={{ width: 220, height: 220 }} />
      </Animated.View>
      <Animated.View style={[{ alignItems: 'center', marginTop: 8 }, titleStyle]}>
        <Text style={s.ar}>زوروا موريتانيا</Text>
        <Text style={s.en}>VISIT MAURITANIA</Text>
      </Animated.View>
      <View style={s.footer}>
        <Text style={s.small}>وزارة السياحة · Ministère du Tourisme</Text>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  bg: { backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  ar: { fontSize: 30, fontWeight: '800', color: C.ink },
  en: { fontSize: 15, letterSpacing: 4, color: C.accent, marginTop: 4 },
  footer: { position: 'absolute', bottom: 48 },
  small: { color: C.muted, fontSize: 12 },
});
