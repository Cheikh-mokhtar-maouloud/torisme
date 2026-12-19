import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import type { List } from '@/src/api';
import { useI18n } from '@/src/i18n';
import type { Place, Service } from '@/src/types';
import { C, Chip, useFetch } from '@/src/ui';
import { currentCoords, notify } from '@/src/util';

const SERVICE_TYPES = ['hotel', 'camp', 'auberge', 'restaurant', 'fuel', 'atm', 'hospital', 'pharmacy', 'artisan'];
const MAURITANIA = { latitude: 20.2, longitude: -10.9, latitudeDelta: 12, longitudeDelta: 12 };

export default function MapScreen() {
  const { t, tr, te } = useI18n();
  const map = useRef<MapView>(null);
  const [layer, setLayer] = useState<string>('places');
  const places = useFetch<List<Place>>(layer === 'places' ? '/api/places?limit=200' : null);
  const services = useFetch<List<Service>>(layer !== 'places' ? `/api/services?limit=200&type=${layer}` : null);

  async function nearMe() {
    const c = await currentCoords();
    if (!c) return notify(t('nearMe'), 'GPS');
    map.current?.animateToRegion({ latitude: c[1], longitude: c[0], latitudeDelta: 1.5, longitudeDelta: 1.5 });
  }

  const markers =
    layer === 'places'
      ? (places.data?.items ?? []).map((p) => ({ id: p._id, title: tr(p.name), sub: te(p.category), loc: p.location, color: C.accent, onPress: () => router.push(`/place/${p._id}`) }))
      : (services.data?.items ?? []).map((s) => ({ id: s._id, title: tr(s.name), sub: s.phone ?? '', loc: s.location, color: C.ocean, onPress: undefined }));

  return (
    <View style={{ flex: 1 }}>
      <MapView ref={map} style={StyleSheet.absoluteFill} initialRegion={MAURITANIA} showsUserLocation>
        {markers.map((m) => (
          <Marker
            key={m.id}
            coordinate={{ latitude: m.loc.coordinates[1], longitude: m.loc.coordinates[0] }}
            title={m.title}
            description={m.sub}
            pinColor={m.color}
            onCalloutPress={m.onPress}
          />
        ))}
      </MapView>
      <ScrollView horizontal style={styles.bar} contentContainerStyle={{ gap: 8, padding: 10 }} showsHorizontalScrollIndicator={false}>
        <Chip label={t('nearMe')} icon="locate-outline" onPress={nearMe} />
        <Chip label={t('places')} active={layer === 'places'} onPress={() => setLayer('places')} />
        {SERVICE_TYPES.map((s) => <Chip key={s} label={te(s)} active={layer === s} onPress={() => setLayer(s)} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ bar: { position: 'absolute', top: 0, left: 0, right: 0, flexGrow: 0 } });
