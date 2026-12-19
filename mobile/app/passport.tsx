import { router } from 'expo-router';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import type { Place } from '@/src/types';
import { Button, C, Card, H1, Icon, P, Row, Screen, State, useFetch } from '@/src/ui';
import { fmtDate } from '@/src/util';

type Me = { passportStamps: { place: Place; at: string }[] };

/** Digital passport: a stamp for every site visited (verified by GPS on the place screen). */
export default function Passport() {
  const { t, tr, lang } = useI18n();
  const { user } = useSession();
  const me = useFetch<Me>(user ? '/api/auth/me' : null);

  if (!user) {
    return (
      <Screen>
        <P>{t('needLogin')}</P>
        <Button label={t('login')} onPress={() => router.push('/auth')} />
      </Screen>
    );
  }

  const stamps = me.data?.passportStamps ?? [];
  return (
    <Screen onRefresh={me.reload}>
      <Card style={{ alignItems: 'center', backgroundColor: '#fdf0e6', borderColor: C.accent }}>
        <Animated.View entering={ZoomIn.springify().damping(8)} style={{ alignItems: 'center' }}>
          <Icon name="ribbon" size={40} color={C.accent} />
          <H1>{stamps.length}</H1>
        </Animated.View>
        <P muted>{t('stamps')}</P>
      </Card>
      <State {...me} reload={me.reload}>
        {stamps.map((s, i) => (
          <Card index={i} key={s.place?._id ?? s.at} onPress={() => s.place && router.push(`/place/${s.place._id}`)}>
            <Row>
              <Icon name="checkmark-circle" color={C.ok} />
              <P style={{ flex: 1, fontWeight: '600' }}>{tr(s.place?.name)}</P>
              <P muted>{fmtDate(s.at, lang)}</P>
            </Row>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
