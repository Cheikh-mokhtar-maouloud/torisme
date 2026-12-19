import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Agency, Experience } from '@/src/types';
import { Button, C, Card, H1, H2, Icon, P, Row, Screen, State, useFetch } from '@/src/ui';
import { money, openDirections } from '@/src/util';

/** Experience type → matching agency tour type, used to list bookable offers. */
const TOUR_TYPE: Record<string, string> = { iron_ore_train: 'iron_ore_train', adventure: 'adventure', geology: 'geology', caravan: 'caravan', guetna: 'guetna' };

export default function ExperienceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tr } = useI18n();
  const ex = useFetch<Experience>(`/api/experiences/${id}`);
  const e = ex.data;
  const agencies = useFetch<List<Agency>>(e && TOUR_TYPE[e.type] ? '/api/agencies' : null);
  const offers = (agencies.data?.items ?? []).flatMap((a) => a.tours.filter((tour) => tour.type === TOUR_TYPE[e?.type ?? '']).map((tour) => ({ a, tour })));

  return (
    <Screen>
      <Stack.Screen options={{ title: e ? tr(e.title) : '' }} />
      <State {...ex} offline={ex.data?.offline} reload={ex.reload}>
        {e && (
          <>
            <H1>{tr(e.title)}</H1>
            <P>{tr(e.summary)}</P>

            {e.sections?.map((s, i) => (
              <Card key={i}>
                <P style={{ fontWeight: '700' }}>{tr(s.title)}</P>
                <P>{tr(s.body)}</P>
              </Card>
            ))}

            {!!e.checklist?.length && (
              <>
                <H2>{t('whatToBring')}</H2>
                <Card>
                  {e.checklist.map((c, i) => (
                    <Row key={i}><Icon name="checkbox-outline" color={C.ok} /><P style={{ flex: 1 }}>{tr(c)}</P></Row>
                  ))}
                </Card>
              </>
            )}

            {!!e.warnings?.length && (
              <>
                <H2>{t('warnings')}</H2>
                <Card style={{ borderColor: C.danger, backgroundColor: '#fdf1ef' }}>
                  {e.warnings.map((w, i) => (
                    <Row key={i}><Icon name="warning-outline" color={C.danger} /><P style={{ flex: 1 }}>{tr(w)}</P></Row>
                  ))}
                </Card>
              </>
            )}

            {!!e.stops?.length && (
              <>
                <H2>{t('stops')}</H2>
                {e.stops.map((s, i) => (
                  <Card key={i} onPress={s.location ? () => openDirections(s.location) : undefined}>
                    <Row><Icon name="location-outline" color={C.accent} /><P style={{ flex: 1 }}>{tr(s.name)}</P>{s.location && <Icon name="navigate-outline" color={C.muted} />}</Row>
                  </Card>
                ))}
              </>
            )}

            {e.type === 'nomad_stay' && <Button label={t('hosts')} icon="bonfire-outline" onPress={() => router.push('/directory?kind=hosts')} />}

            {!!offers.length && <H2>{t('book')}</H2>}
            {offers.map(({ a, tour }) => (
              <Card key={tour._id}>
                <P style={{ fontWeight: '700' }}>{tr(tour.title)}</P>
                <P muted>{a.name} · {tour.durationDays} {t('days')} · {money(tour.price)}</P>
                <Button label={t('book')} onPress={() => router.push(`/book?type=tour&id=${a._id}&tourId=${tour._id}&price=${tour.price}`)} />
              </Card>
            ))}
          </>
        )}
      </State>
    </Screen>
  );
}
