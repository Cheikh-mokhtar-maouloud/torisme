import { router } from 'expo-router';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Experience } from '@/src/types';
import { C, Card, Icon, P, Pill, Row, Screen, State, useFetch, type IconName } from '@/src/ui';
import { inSeason } from '@/src/util';

const ICONS: Record<string, IconName> = {
  iron_ore_train: 'train-outline',
  guetna: 'leaf-outline',
  nomad_stay: 'bonfire-outline',
  geology: 'planet-outline',
  adventure: 'bicycle-outline',
  caravan: 'footsteps-outline',
};

export default function Experiences() {
  const { t, tr } = useI18n();
  const ex = useFetch<List<Experience>>('/api/experiences');
  return (
    <Screen onRefresh={ex.reload}>
      <State {...ex} offline={ex.data?.offline} reload={ex.reload}>
        {ex.data?.items.map((e, i) => (
          <Card key={e._id} index={i} onPress={() => router.push(`/experience/${e.slug}`)}>
            <Row>
              <Icon name={ICONS[e.type] ?? 'star-outline'} size={26} color={C.accent} />
              <P style={{ fontWeight: '700', fontSize: 17, flex: 1 }}>{tr(e.title)}</P>
              {inSeason(e.season) && <Pill label={t('inSeason')} color={C.accent} text="#fff" />}
            </Row>
            <P muted>{tr(e.summary)}</P>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
