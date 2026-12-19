import { router } from 'expo-router';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Place } from '@/src/types';
import { C, Card, Icon, P, Row, Screen, State, useFetch } from '@/src/ui';

/** Web build fallback: react-native-maps only runs on iOS/Android, so the web preview lists the places instead. */
export default function MapWeb() {
  const { tr, te } = useI18n();
  const places = useFetch<List<Place>>('/api/places?limit=200');
  return (
    <Screen>
      <State {...places} reload={places.reload}>
        {places.data?.items.map((p) => (
          <Card key={p._id} onPress={() => router.push(`/place/${p._id}`)}>
            <Row>
              <Icon name="location" color={C.accent} />
              <P style={{ flex: 1, fontWeight: '600' }}>{tr(p.name)}</P>
              <P muted>{te(p.category)}</P>
            </Row>
          </Card>
        ))}
      </State>
    </Screen>
  );
}
