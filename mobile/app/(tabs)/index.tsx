import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { track, type List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { AlertItem, Experience, Itinerary, Place } from '@/src/types';
import { PlaceCard } from '@/src/PlaceCard';
import { C, Card, Chip, Field, H2, Icon, P, Pill, Row, Screen, State, useFetch } from '@/src/ui';
import { inSeason } from '@/src/util';

const CATEGORIES = ['historic_city', 'mosque_manuscripts', 'archaeological', 'nature_reserve', 'desert_oasis', 'geological', 'museum', 'market', 'beach'];
const SEVERITY = { info: C.ocean, warning: C.warn, danger: C.danger };

export default function Discover() {
  const { t, tr, te, lang } = useI18n();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [cat, setCat] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 400);
    return () => clearTimeout(id);
  }, [q]);
  useEffect(() => {
    if (debounced.length > 2) track({ type: 'search', query: debounced, language: lang });
  }, [debounced, lang]);

  const params = new URLSearchParams({ limit: '100' });
  if (cat) params.set('category', cat);
  if (debounced) params.set('q', debounced);
  const places = useFetch<List<Place>>(`/api/places?${params}`);
  const alerts = useFetch<List<AlertItem>>('/api/alerts');
  const exps = useFetch<List<Experience>>('/api/experiences');
  const its = useFetch<List<Itinerary>>('/api/itineraries');
  const seasonal = exps.data?.items.filter((e) => inSeason(e.season)) ?? [];

  return (
    <Screen onRefresh={() => [places, alerts, exps, its].forEach((f) => f.reload())}>
      {alerts.data?.items.map((a) => (
        <Card key={a._id} style={{ borderColor: SEVERITY[a.severity], borderWidth: 1.5 }}>
          <Row>
            <Icon name="warning-outline" color={SEVERITY[a.severity]} />
            <P style={{ fontWeight: '700', color: SEVERITY[a.severity], flex: 1 }}>{tr(a.title)}</P>
          </Row>
          {!!a.body && <P>{tr(a.body)}</P>}
        </Card>
      ))}

      <Field label="" placeholder={t('search')} value={q} onChangeText={setQ} returnKeyType="search" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label={t('all')} active={!cat} onPress={() => setCat(null)} />
        {CATEGORIES.map((c) => <Chip key={c} label={te(c)} active={cat === c} onPress={() => setCat(c === cat ? null : c)} />)}
      </ScrollView>

      {!q && !cat && seasonal.map((e) => (
        <Card key={e._id} onPress={() => router.push(`/experience/${e.slug}`)} style={{ backgroundColor: '#fdf0e6', borderColor: C.accent }}>
          <Pill label={t('inSeason')} color={C.accent} text="#fff" />
          <P style={{ fontWeight: '700', fontSize: 16 }}>{tr(e.title)}</P>
          <P muted>{tr(e.summary)}</P>
        </Card>
      ))}

      {!q && !cat && !!its.data?.items.length && (
        <>
          <H2>{t('readyRoutes')}</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {its.data.items.map((it) => (
              <Card key={it._id} style={{ width: 220 }} onPress={() => router.push(`/itinerary/${it.slug}`)}>
                <Icon name="trail-sign-outline" color={C.ocean} />
                <P style={{ fontWeight: '700' }}>{tr(it.title)}</P>
                <P muted>{it.days} {t('days')}{it.totalKm ? ` · ${it.totalKm} ${t('km')}` : ''}</P>
              </Card>
            ))}
          </ScrollView>
        </>
      )}

      <H2>{q || cat ? t('places') : t('topPlaces')}</H2>
      <State {...places} offline={places.data?.offline} reload={places.reload}>
        <View style={{ gap: 10 }}>
          {places.data?.items.map((p, i) => <PlaceCard key={p._id} p={p} index={i} />)}
          {!places.data?.items.length && <P muted>{t('noData')}</P>}
        </View>
      </State>
    </Screen>
  );
}
