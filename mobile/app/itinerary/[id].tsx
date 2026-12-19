import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '@/src/i18n';
import { PlaceCard } from '@/src/PlaceCard';
import { useSession } from '@/src/session';
import type { Itinerary } from '@/src/types';
import { Button, H1, H2, P, Screen, State, useFetch } from '@/src/ui';

export default function ItineraryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tr } = useI18n();
  const { plan, togglePlan } = useSession();
  const it = useFetch<Itinerary>(`/api/itineraries/${id}`);
  const d = it.data;
  const days = d ? [...new Set(d.stops.map((s) => s.day))].sort((a, b) => a - b) : [];

  return (
    <Screen>
      <State {...it} offline={it.data?.offline} reload={it.reload}>
        {d && (
          <>
            <H1>{tr(d.title)}</H1>
            <P muted>{d.days} {t('days')}{d.totalKm ? ` · ~${d.totalKm} ${t('km')}` : ''}</P>
            {!!d.summary && <P>{tr(d.summary)}</P>}
            {days.map((day) => (
              <View key={day} style={{ gap: 8 }}>
                <H2>{t('day')} {day}</H2>
                {d.stops.filter((s) => s.day === day && s.place).map((s) => <PlaceCard key={s.place._id} p={s.place} />)}
              </View>
            ))}
            <Button
              label={t('addToPlan')}
              icon="add"
              onPress={() => d.stops.forEach((s) => s.place && !plan.includes(s.place._id) && togglePlan(s.place._id))}
            />
          </>
        )}
      </State>
    </Screen>
  );
}
