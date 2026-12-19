import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { InfoPage } from '@/src/types';
import { C, Card, Icon, P, Row, Screen, State, useFetch, type IconName } from '@/src/ui';

const ICONS: Record<string, IconName> = {
  passport: 'airplane-outline', cash: 'cash-outline', people: 'people-outline', shirt: 'shirt-outline', call: 'call-outline', sunny: 'sunny-outline',
};

export default function Info() {
  const { tr } = useI18n();
  const info = useFetch<List<InfoPage>>('/api/info');
  return (
    <Screen onRefresh={info.reload}>
      <State {...info} offline={info.data?.offline} reload={info.reload}>
        {info.data?.items.map((i) => (
          <Card key={i._id}>
            <Row>
              <Icon name={ICONS[i.icon ?? ''] ?? 'information-circle-outline'} color={C.accent} />
              <P style={{ fontWeight: '700', fontSize: 16 }}>{tr(i.title)}</P>
            </Row>
            <P>{tr(i.body)}</P>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
