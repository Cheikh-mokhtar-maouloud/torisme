import { Link, Stack } from 'expo-router';
import { H1, Screen } from '@/src/ui';

export default function NotFound() {
  return (
    <Screen>
      <Stack.Screen options={{ title: '404' }} />
      <H1>404</H1>
      <Link href="/">←</Link>
    </Screen>
  );
}
