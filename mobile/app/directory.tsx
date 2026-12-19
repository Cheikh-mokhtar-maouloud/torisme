import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Agency, Guide, Host, Service } from '@/src/types';
import { Button, C, Card, Chip, P, Pill, Row, Screen, Stars, State, useFetch } from '@/src/ui';
import { call, money, openDirections, openWhatsApp } from '@/src/util';

type Kind = 'guides' | 'agencies' | 'hosts' | 'crafts' | 'services';
const SERVICE_TYPES = ['hotel', 'camp', 'auberge', 'restaurant', 'fuel', 'atm', 'exchange', 'hospital', 'pharmacy', 'police'];

function Contact({ whatsapp, phone }: { whatsapp?: string; phone?: string }) {
  const { t } = useI18n();
  if (!whatsapp && !phone) return null;
  return (
    <Row>
      {whatsapp && <Button style={{ flex: 1 }} tone="ok" icon="logo-whatsapp" label={t('whatsapp')} onPress={() => openWhatsApp(whatsapp)} />}
      {phone && <Button style={{ flex: 1 }} tone="ghost" icon="call-outline" label={t('call')} onPress={() => call(phone)} />}
    </Row>
  );
}

export default function Directory() {
  const { kind = 'services' } = useLocalSearchParams<{ kind?: Kind }>();
  const { t, tr, te } = useI18n();
  const [type, setType] = useState('hotel');

  const path = {
    guides: '/api/guides',
    agencies: '/api/agencies',
    hosts: '/api/hosts',
    crafts: '/api/services?type=artisan,market&limit=200',
    services: `/api/services?type=${type}&limit=200`,
  }[kind];
  const list = useFetch<List<Guide | Agency | Host | Service>>(path);
  const title = { guides: t('guides'), agencies: t('agencies'), hosts: t('hosts'), crafts: t('crafts'), services: t('services') }[kind];

  return (
    <Screen onRefresh={list.reload}>
      <Stack.Screen options={{ title }} />
      {kind === 'services' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SERVICE_TYPES.map((s) => <Chip key={s} label={te(s)} active={type === s} onPress={() => setType(s)} />)}
        </ScrollView>
      )}
      <State {...list} offline={list.data?.offline} reload={list.reload}>
        {!list.data?.items.length && <P muted>{t('noData')}</P>}

        {kind === 'guides' && (list.data?.items as Guide[] | undefined)?.map((g) => (
          <Card key={g._id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700' }}>{g.name}</P>
              <Pill label={`✓ ${t('verified')} ${g.licenseNo ?? ''}`} color="#dcefe2" text={C.ok} />
            </Row>
            {!!g.ratingAvg && <Stars value={g.ratingAvg} size={13} />}
            {!!tr(g.bio) && <P>{tr(g.bio)}</P>}
            <P muted>🗣 {g.languages?.join(', ')} · {money(g.dailyRate)}{t('perDay')}</P>
            <Contact whatsapp={g.whatsapp} phone={g.phone} />
            <Button label={t('book')} onPress={() => router.push(`/book?type=guide&id=${g._id}&price=${g.dailyRate ?? 0}`)} />
          </Card>
        ))}

        {kind === 'agencies' && (list.data?.items as Agency[] | undefined)?.map((a) => (
          <Card key={a._id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700' }}>{a.name}</P>
              <Pill label={`✓ ${a.licenseNo}`} color="#dcefe2" text={C.ok} />
            </Row>
            {!!tr(a.description) && <P>{tr(a.description)}</P>}
            {a.tours.map((tour) => (
              <Row key={tour._id} style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 }}>
                <P style={{ flex: 1 }}>{tr(tour.title)}{'\n'}<P muted>{tour.durationDays} {t('days')} · {money(tour.price)}</P></P>
                <Button label={t('book')} tone="ghost" onPress={() => router.push(`/book?type=tour&id=${a._id}&tourId=${tour._id}&price=${tour.price ?? 0}`)} />
              </Row>
            ))}
            <Contact whatsapp={a.whatsapp} phone={a.phone} />
          </Card>
        ))}

        {kind === 'hosts' && (list.data?.items as Host[] | undefined)?.map((h) => (
          <Card key={h._id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700' }}>{h.familyName}</P>
              <P style={{ color: C.accent, fontWeight: '700' }}>{money(h.pricePerNight)}{t('perNight')}</P>
            </Row>
            {!!tr(h.description) && <P>{tr(h.description)}</P>}
            <P muted>{t('capacity')}: {h.capacity} · 🗣 {h.languages?.join(', ')}</P>
            <Row>{h.offerings?.map((o) => <Pill key={o} label={te(o)} />)}</Row>
            <Button label={t('book')} icon="bonfire-outline" onPress={() => router.push(`/book?type=host&id=${h._id}&price=${h.pricePerNight}&max=${h.capacity}`)} />
          </Card>
        ))}

        {(kind === 'services' || kind === 'crafts') && (list.data?.items as Service[] | undefined)?.map((s) => (
          <Card key={s._id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700', flex: 1 }}>{tr(s.name)}</P>
              {s.licensed && <Pill label={`✓ ${t('verified')}`} color="#dcefe2" text={C.ok} />}
              {!!s.priceRange && <Pill label={s.priceRange} />}
            </Row>
            {!!tr(s.description) && <P>{tr(s.description)}</P>}
            {!!s.crafts?.length && <P muted>{s.crafts.join(' · ')}</P>}
            <Row>
              <Button style={{ flex: 1 }} label={t('directions')} icon="navigate-outline" tone="ghost" onPress={() => openDirections(s.location)} />
              {(s.whatsapp || s.phone) && (
                <Button style={{ flex: 1 }} tone="ghost" label={s.whatsapp ? t('whatsapp') : t('call')} icon={s.whatsapp ? 'logo-whatsapp' : 'call-outline'} onPress={() => (s.whatsapp ? openWhatsApp(s.whatsapp) : call(s.phone))} />
              )}
            </Row>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
