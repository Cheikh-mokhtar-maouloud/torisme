import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { send } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { Button, Chip, Field, H2, P, Row, Screen, Stars } from '@/src/ui';
import { currentCoords, notify } from '@/src/util';

const TYPES = ['road_closed', 'site_maintenance', 'safety', 'other'] as const;

/** Problem reports (road closed, site needing maintenance…) and the visitor satisfaction survey. */
export default function Report() {
  const params = useLocalSearchParams<{ type?: string }>();
  const survey = params.type === 'satisfaction';
  const { t, te } = useI18n();
  const [type, setType] = useState<string>(TYPES[0]);
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const c = survey ? null : await currentCoords();
      await send('/api/reports', 'POST', {
        type: survey ? 'satisfaction' : type,
        message: message || undefined,
        rating: survey ? rating : undefined,
        location: c ? { type: 'Point', coordinates: c } : undefined,
      });
      notify(t('thanks'));
      router.back();
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {survey ? (
        <>
          <H2>{t('survey')}</H2>
          <Stars value={rating} onChange={setRating} size={36} />
        </>
      ) : (
        <>
          <H2>{t('reportType')}</H2>
          <Row>{TYPES.map((x) => <Chip key={x} label={te(x)} active={type === x} onPress={() => setType(x)} />)}</Row>
          <P muted>{t('locationShared')}</P>
        </>
      )}
      <Field label={t('message')} value={message} onChangeText={setMessage} multiline />
      <Button label={t('send')} onPress={submit} disabled={busy || (survey && !rating) || (!survey && !message)} />
    </Screen>
  );
}
