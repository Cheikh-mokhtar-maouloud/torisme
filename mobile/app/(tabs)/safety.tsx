import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { get, send, type List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import type { Trip } from '@/src/types';
import { Button, C, Card, H2, Icon, P, Pill, Pulse, Row, Screen } from '@/src/ui';
import { currentCoords, fmtDate, notify } from '@/src/util';

export default function Safety() {
  const { t, te, lang } = useI18n();
  const { user } = useSession();
  const [trips, setTrips] = useState<Trip[]>([]);

  const load = useCallback(() => {
    if (!user) return setTrips([]);
    get<List<Trip>>('/api/trips?status=active,overdue,escalated')
      .then((d) => setTrips(d.items))
      .catch(() => {});
  }, [user]);
  useFocusEffect(load);

  function sos() {
    Alert.alert(t('sos'), t('sosConfirm'), [
      { text: '✕', style: 'cancel' },
      {
        text: 'SOS',
        style: 'destructive',
        onPress: async () => {
          const c = await currentCoords();
          try {
            await send('/api/reports', 'POST', { type: 'sos', location: c ? { type: 'Point', coordinates: c } : undefined });
            notify(t('sosSent'));
          } catch {
            // No data network: fall back to an SMS the user can send manually
            notify(t('offline'), c ? `SOS ${c[1].toFixed(5)},${c[0].toFixed(5)}` : 'SOS');
          }
        },
      },
    ]);
  }

  async function tripAction(trip: Trip, action: 'checkin' | 'complete' | 'extend') {
    const c = await currentCoords();
    const body: Record<string, unknown> = { action, coordinates: c ?? undefined };
    if (action === 'extend') body.expectedReturnAt = new Date(Math.max(Date.now(), new Date(trip.expectedReturnAt).getTime()) + 2 * 3600e3).toISOString();
    try {
      await send(`/api/trips/${trip._id}`, 'PATCH', body);
      load();
    } catch (e) {
      notify(t('error'), (e as Error).message);
    }
  }

  return (
    <Screen>
      <View>
      <Pulse color={C.danger} />
      <Pressable onPress={sos} style={({ pressed }) => ({ backgroundColor: C.danger, borderRadius: 16, padding: 22, alignItems: 'center', gap: 6, opacity: pressed ? 0.8 : 1 })}>
        <Icon name="alert-circle" size={40} color="#fff" />
        <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>{t('sos')}</Text>
      </Pressable>
      </View>

      <Button label={t('registerTrip')} icon="navigate-outline" tone="ocean" onPress={() => (user ? router.push('/trip-new') : router.push('/auth'))} />
      <P muted>{t('tripInfo')}</P>

      {!!trips.length && <H2>{t('myTrips')}</H2>}
      {trips.map((tr, i) => {
        const late = new Date(tr.expectedReturnAt) < new Date();
        return (
          <Card key={tr._id} index={i} style={late ? { borderColor: C.danger, borderWidth: 1.5 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700', flex: 1 }}>{tr.route.map((r) => r.name).join(' → ')}</P>
              <Pill label={te(tr.status)} color={late ? '#fde2df' : C.sand2} text={late ? C.danger : C.ink} />
            </Row>
            <P muted>{t('expectedReturn')}: {fmtDate(tr.expectedReturnAt, lang, true)}</P>
            <View style={{ gap: 8, marginTop: 6 }}>
              <Button label={t('arrived')} icon="checkmark-circle-outline" tone="ok" onPress={() => tripAction(tr, 'complete')} />
              <Row>
                <Button style={{ flex: 1 }} label={t('checkIn')} tone="ghost" onPress={() => tripAction(tr, 'checkin')} />
                <Button style={{ flex: 1 }} label={t('extend')} tone="ghost" onPress={() => tripAction(tr, 'extend')} />
              </Row>
            </View>
          </Card>
        );
      })}

      <H2>{t('safety')}</H2>
      <Card onPress={() => router.push('/roads')}>
        <Row><Icon name="car-outline" color={C.ocean} /><P style={{ fontWeight: '600' }}>{t('roads')}</P></Row>
      </Card>
      <Card onPress={() => router.push('/info')}>
        <Row><Icon name="call-outline" color={C.ocean} /><P style={{ fontWeight: '600' }}>{t('emergencyNumbers')} · {t('practicalInfo')}</P></Row>
      </Card>
    </Screen>
  );
}
