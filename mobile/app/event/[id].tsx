import { router, useLocalSearchParams } from 'expo-router';
import { Share } from 'react-native';
import { useI18n } from '@/src/i18n';
import type { EventItem } from '@/src/types';
import { Button, H1, P, Pill, Row, Screen, State, useFetch } from '@/src/ui';
import { fmtDate, openDirections } from '@/src/util';

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tr, te, lang } = useI18n();
  const ev = useFetch<EventItem>(`/api/events/${id}`);
  const e = ev.data;
  const loc = e?.location ?? e?.place?.location;

  return (
    <Screen>
      <State {...ev} offline={ev.data?.offline} reload={ev.reload}>
        {e && (
          <>
            <Pill label={te(e.category)} />
            <H1>{tr(e.title)}</H1>
            <P muted>{fmtDate(e.startDate, lang, true)} — {fmtDate(e.endDate, lang, true)}</P>
            {!!e.organizer && <P muted>{e.organizer}</P>}
            {!!tr(e.description) && <P>{tr(e.description)}</P>}
            <Row>
              {loc && <Button style={{ flex: 1 }} label={t('directions')} icon="navigate-outline" onPress={() => openDirections(loc)} />}
              <Button
                style={{ flex: 1 }}
                tone="ghost"
                icon="share-outline"
                label="Share"
                onPress={() => Share.share({ message: `${tr(e.title)} — ${fmtDate(e.startDate, lang)}` })}
              />
            </Row>
            {e.place && <Button tone="ghost" label={tr(e.place.name)} icon="location-outline" onPress={() => router.push(`/place/${e.place!._id}`)} />}
          </>
        )}
      </State>
    </Screen>
  );
}
