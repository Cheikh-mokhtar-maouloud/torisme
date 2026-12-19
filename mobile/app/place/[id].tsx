import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { send, track, type List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import type { Place, Review } from '@/src/types';
import { Button, C, Card, Field, H1, H2, Icon, P, Pill, Row, Screen, Stars, State, useFetch } from '@/src/ui';
import { currentCoords, distanceKm, fmtDate, money, notify, openDirections } from '@/src/util';

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tr, te, lang } = useI18n();
  const { user, plan, togglePlan } = useSession();
  const place = useFetch<Place>(`/api/places/${id}`);
  const p = place.data;
  const reviews = useFetch<List<Review>>(p ? `/api/reviews?targetType=place&targetId=${p._id}` : null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [nearKm, setNearKm] = useState<number | null>(null);

  useEffect(() => {
    if (!p) return;
    track({ type: 'view', targetType: 'place', targetId: p._id, language: lang });
    // When the visitor is at the site, highlight the audio guide and the passport stamp
    currentCoords().then((c) => c && setNearKm(distanceKm(c, p.location.coordinates)));
  }, [p, lang]);

  const audio = p?.audioGuide?.find((a) => a.lang === lang) ?? p?.audioGuide?.[0];
  const onSite = nearKm !== null && nearKm < 3;

  async function stamp() {
    if (!user) return router.push('/auth');
    const c = await currentCoords();
    if (!c || !p) return notify(t('tooFar'));
    try {
      await send('/api/passport', 'POST', { placeId: p._id, lat: c[1], lng: c[0] });
      notify(t('stamped'));
    } catch (e) {
      notify(t('tooFar'), (e as Error).message);
    }
  }

  async function review() {
    if (!user) return router.push('/auth');
    if (!rating || !p) return;
    try {
      await send('/api/reviews', 'POST', { targetType: 'place', targetId: p._id, rating, text: text || undefined });
      setRating(0);
      setText('');
      notify(t('reviewPending'));
    } catch (e) {
      notify(t('error'), (e as Error).message);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: p ? tr(p.name) : '' }} />
      <State {...place} offline={place.data?.offline} reload={place.reload}>
        {p && (
          <>
            {!!p.images?.[0]?.url && <Image source={{ uri: p.images[0].url }} style={{ width: '100%', height: 200, borderRadius: 12 }} />}
            <H1>{tr(p.name)}</H1>
            <Row>
              <Pill label={te(p.category)} />
              {p.unesco && <Pill label="UNESCO" color="#dbeafe" text="#1e3a8a" />}
              {!!p.stats?.ratingCount && <Stars value={p.stats.ratingAvg} size={14} />}
              {nearKm !== null && <P muted>{Math.round(nearKm)} {t('km')}</P>}
            </Row>
            {!!p.summary && <P style={{ fontWeight: '600' }}>{tr(p.summary)}</P>}
            {!!tr(p.description) && <P>{tr(p.description)}</P>}

            <Row>
              <Button style={{ flex: 1 }} label={t('directions')} icon="navigate-outline" onPress={() => openDirections(p.location)} />
              <Button
                style={{ flex: 1 }}
                tone={plan.includes(p._id) ? 'ok' : 'ghost'}
                label={plan.includes(p._id) ? t('inPlan') : t('addToPlan')}
                icon={plan.includes(p._id) ? 'checkmark' : 'add'}
                onPress={() => togglePlan(p._id)}
              />
            </Row>

            {(audio || onSite) && (
              <Card style={onSite ? { borderColor: C.ocean, borderWidth: 1.5 } : undefined}>
                {audio && <Button label={t('audioGuide')} icon="headset-outline" tone="ocean" onPress={() => Linking.openURL(audio.url)} />}
                {onSite && <Button label={t('stamp')} icon="ribbon-outline" tone="ghost" onPress={stamp} />}
              </Card>
            )}

            <Card>
              {!!tr(p.bestTimeToVisit) && <Info icon="sunny-outline" label={t('bestTime')} value={tr(p.bestTimeToVisit)} />}
              {!!tr(p.openingHours) && <Info icon="time-outline" label={t('hours')} value={tr(p.openingHours)} />}
              {p.entryFee?.amount != null && <Info icon="ticket-outline" label={t('fee')} value={money(p.entryFee.amount)} />}
              {!!p.access?.roadType && (
                <Info
                  icon="car-outline"
                  label={t('access')}
                  value={[te(p.access.roadType), p.access.from ? `${tr(p.access.from)}${p.access.distanceKm ? ` (${p.access.distanceKm} ${t('km')})` : ''}` : '', p.access.needs4x4 ? t('needs4x4') : '']
                    .filter(Boolean)
                    .join(' · ')}
                />
              )}
            </Card>

            {!!tr(p.science) && (
              <Card style={{ backgroundColor: '#e8f3f3', borderColor: '#b9dcdc' }}>
                <Row><Icon name="planet-outline" color={C.ocean} /><P style={{ fontWeight: '700', color: C.ocean }}>{t('science')}</P></Row>
                <P>{tr(p.science)}</P>
              </Card>
            )}

            <H2>{t('reviews')}</H2>
            {reviews.data?.items.map((r) => (
              <Card key={r._id}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <P style={{ fontWeight: '600' }}>{r.authorName}</P>
                  <Stars value={r.rating} size={13} />
                </Row>
                {!!r.text && <P>{r.text}</P>}
                <P muted>{fmtDate(r.createdAt, lang)}</P>
              </Card>
            ))}
            <Card>
              <P style={{ fontWeight: '600' }}>{t('writeReview')}</P>
              <Stars value={rating} onChange={setRating} size={26} />
              <Field label="" value={text} onChangeText={setText} multiline />
              <Button label={t('send')} onPress={review} disabled={!rating} />
            </Card>
          </>
        )}
      </State>
    </Screen>
  );
}

function Info({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 4 }}>
      <Icon name={icon} color={C.accent} />
      <View style={{ flex: 1 }}>
        <P muted style={{ fontSize: 12 }}>{label}</P>
        <P>{value}</P>
      </View>
    </View>
  );
}
