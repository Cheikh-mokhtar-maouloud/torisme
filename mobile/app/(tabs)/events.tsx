import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { EventItem } from '@/src/types';
import { C, Card, Chip, H2, Icon, P, Pill, Row, Screen, State, useFetch } from '@/src/ui';
import { fmtDate } from '@/src/util';

const REGIONS = ['adrar', 'tagant', 'dakhlet_nouadhibou', 'nouakchott_ouest', 'hodh_ech_chargui', 'trarza', 'inchiri'];
const REGION_NAMES: Record<string, string> = {
  adrar: 'آدرار / Adrar', tagant: 'تكانت / Tagant', dakhlet_nouadhibou: 'نواذيبو / Nouadhibou', nouakchott_ouest: 'نواكشوط / Nouakchott',
  hodh_ech_chargui: 'الحوض الشرقي', trarza: 'الترارزة / Trarza', inchiri: 'إينشيري / Inchiri',
};

export default function Events() {
  const { t, tr, te, lang } = useI18n();
  const [region, setRegion] = useState<string | null>(null);
  const ev = useFetch<List<EventItem>>(`/api/events?limit=200${region ? `&region=${region}` : ''}`);

  // Group events by month for a calendar-like list
  const groups = new Map<string, EventItem[]>();
  ev.data?.items.forEach((e) => {
    const k = new Date(e.startDate).toLocaleDateString(lang === 'ar' ? 'ar-MR' : lang, { month: 'long', year: 'numeric' });
    groups.set(k, [...(groups.get(k) ?? []), e]);
  });

  return (
    <Screen onRefresh={ev.reload}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label={t('all')} active={!region} onPress={() => setRegion(null)} />
        {REGIONS.map((r) => <Chip key={r} label={REGION_NAMES[r]} active={region === r} onPress={() => setRegion(r)} />)}
      </ScrollView>
      <State {...ev} offline={ev.data?.offline} reload={ev.reload}>
        {[...groups.entries()].map(([month, items]) => (
          <View key={month} style={{ gap: 10 }}>
            <H2>{month}</H2>
            {items.map((e, i) => (
              <Card key={e._id} index={i} onPress={() => router.push(`/event/${e._id}`)}>
                <Row>
                  <Pill label={te(e.category)} />
                  <Icon name="calendar-outline" size={14} color={C.muted} />
                  <P muted>{fmtDate(e.startDate, lang)} — {fmtDate(e.endDate, lang)}</P>
                </Row>
                <P style={{ fontWeight: '700', fontSize: 16 }}>{tr(e.title)}</P>
                {!!e.place && <P muted>📍 {tr(e.place.name)}</P>}
              </Card>
            ))}
          </View>
        ))}
        {!ev.data?.items.length && <P muted>{t('noData')}</P>}
      </State>
    </Screen>
  );
}
