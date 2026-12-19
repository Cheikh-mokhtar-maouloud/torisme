import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Road } from '@/src/types';
import { C, Card, Icon, P, Pill, Row, Screen, State, useFetch } from '@/src/ui';
import { fmtDate } from '@/src/util';

const COND: Record<string, string> = { good: C.ok, fair: C.warn, poor: C.danger, closed: C.danger };

export default function Roads() {
  const { t, tr, te, lang } = useI18n();
  const roads = useFetch<List<Road>>('/api/roads');
  return (
    <Screen onRefresh={roads.reload}>
      <State {...roads} offline={roads.data?.offline} reload={roads.reload}>
        {roads.data?.items.map((r, i) => (
          <Card key={r._id} index={i} style={r.condition === 'closed' ? { borderColor: C.danger, borderWidth: 1.5 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <P style={{ fontWeight: '700', flex: 1 }}>{tr(r.name)}</P>
              <Pill label={te(r.condition)} color={COND[r.condition]} text="#fff" />
            </Row>
            <Row>
              <Pill label={`${t('surface')}: ${te(r.surface)}`} />
              {r.lengthKm != null && <Pill label={`${r.lengthKm} ${t('km')}`} />}
            </Row>
            {r.maxKmWithoutFuel != null && (
              <Row>
                <Icon name="speedometer-outline" color={r.maxKmWithoutFuel > 150 ? C.danger : C.muted} />
                <P>{t('noFuelFor')}: {r.maxKmWithoutFuel} {t('km')}</P>
              </Row>
            )}
            <Row>
              <Icon name="cellular-outline" color={r.coverage === 'none' ? C.danger : C.muted} />
              <P>{t('coverage')}: {te(r.coverage)}</P>
            </Row>
            {!!tr(r.notes) && <P muted>{tr(r.notes)}</P>}
            <P muted style={{ fontSize: 12 }}>{fmtDate(r.updatedAt, lang)}</P>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
