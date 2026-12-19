import { router } from 'expo-router';
import { useI18n } from './i18n';
import type { Place } from './types';
import { Card, P, Pill, Row, Stars } from './ui';

export function PlaceCard({ p, index = 0 }: { p: Place; index?: number }) {
  const { tr, te } = useI18n();
  return (
    <Card index={index} onPress={() => router.push(`/place/${p._id}`)}>
      <Row style={{ justifyContent: 'space-between' }}>
        <P style={{ fontWeight: '700', fontSize: 16 }}>{tr(p.name)}</P>
        {p.unesco && <Pill label="UNESCO" color="#dbeafe" text="#1e3a8a" />}
      </Row>
      <Row>
        <Pill label={te(p.category)} />
        {!!p.stats?.ratingCount && <Stars value={p.stats.ratingAvg} size={13} />}
      </Row>
      {!!p.summary && <P muted>{tr(p.summary)}</P>}
    </Card>
  );
}
