import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { send, type List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import type { Place } from '@/src/types';
import { Button, C, Card, H2, Icon, P, Row, Screen, State, useFetch } from '@/src/ui';
import { currentCoords, notify, openDirections } from '@/src/util';

type Plan = {
  totalKm: number;
  totalDays: number;
  days: { day: number; km: number; hours: number; stops: { place: Place; km: number; driveH: number }[] }[];
};

export default function Planner() {
  const { t, tr } = useI18n();
  const { plan, togglePlan, clearPlan } = useSession();
  const places = useFetch<List<Place>>('/api/places?limit=200');
  const [result, setResult] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);

  async function build() {
    setBusy(true);
    try {
      const c = await currentCoords();
      setResult(await send<Plan>('/api/planner', 'POST', { placeIds: plan, start: c ? { lat: c[1], lng: c[0] } : undefined }));
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <Screen>
        <Card style={{ backgroundColor: '#e8f3f3' }}>
          <P style={{ fontWeight: '800', fontSize: 18 }}>{result.totalDays} {t('days')} · ~{result.totalKm} {t('km')}</P>
        </Card>
        {result.days.map((d) => (
          <View key={d.day} style={{ gap: 8 }}>
            <H2>{t('day')} {d.day} <P muted>({d.km} {t('km')})</P></H2>
            {d.stops.map((s) => (
              <Card key={s.place._id} onPress={() => router.push(`/place/${s.place._id}`)}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <P style={{ fontWeight: '700', flex: 1 }}>{tr(s.place.name)}</P>
                  <Icon name="navigate-outline" color={C.accent} />
                </Row>
                <P muted>🚙 {s.km} {t('km')} · {s.driveH} h {t('drive')}</P>
                <Button label={t('directions')} tone="ghost" onPress={() => openDirections(s.place.location)} />
              </Card>
            ))}
          </View>
        ))}
        <Button label="↺" tone="ghost" onPress={() => setResult(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <P muted>{t('choosePlaces')}</P>
      <State {...places} offline={places.data?.offline} reload={places.reload}>
        {places.data?.items.map((p) => {
          const on = plan.includes(p._id);
          return (
            <Card key={p._id} onPress={() => togglePlan(p._id)} style={on ? { borderColor: C.accent, borderWidth: 1.5 } : undefined}>
              <Row>
                <Icon name={on ? 'checkbox' : 'square-outline'} color={on ? C.accent : C.muted} />
                <P style={{ flex: 1 }}>{tr(p.name)}</P>
              </Row>
            </Card>
          );
        })}
      </State>
      <Button label={`${t('planTrip')} (${plan.length})`} icon="sparkles-outline" onPress={build} disabled={!plan.length || busy} />
      {!!plan.length && <Button label="✕" tone="ghost" onPress={clearPlan} />}
    </Screen>
  );
}
