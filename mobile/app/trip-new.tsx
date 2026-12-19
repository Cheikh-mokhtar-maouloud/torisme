import { router } from 'expo-router';
import { useState } from 'react';
import { send } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { Button, Card, Field, H2, P, Row, Screen } from '@/src/ui';
import { notify } from '@/src/util';

export default function NewTrip() {
  const { t } = useI18n();
  const [f, setF] = useState({
    travelerName: '', travelerPhone: '', people: '1', vehicle: '', plate: '', guideName: '',
    contactName: '', contactPhone: '', route: '', departInH: '0', returnInH: '24',
  });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const [busy, setBusy] = useState(false);

  async function save() {
    const route = f.route.split('\n').map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
    if (!f.travelerName || !f.travelerPhone || !f.contactName || !f.contactPhone || !route.length) return notify(t('error'), '*');
    const departAt = new Date(Date.now() + Number(f.departInH || 0) * 3600e3);
    const expectedReturnAt = new Date(departAt.getTime() + Number(f.returnInH || 24) * 3600e3);
    setBusy(true);
    try {
      await send('/api/trips', 'POST', {
        travelerName: f.travelerName,
        travelerPhone: f.travelerPhone,
        people: Number(f.people) || 1,
        vehicle: { description: f.vehicle || undefined, plate: f.plate || undefined },
        guideName: f.guideName || undefined,
        emergencyContact: { name: f.contactName, phone: f.contactPhone },
        route,
        departAt,
        expectedReturnAt,
      });
      router.back();
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <P muted>{t('tripInfo')}</P>
      <Field label={`${t('travelerName')} *`} value={f.travelerName} onChangeText={set('travelerName')} />
      <Field label={`${t('phone')} *`} value={f.travelerPhone} onChangeText={set('travelerPhone')} keyboardType="phone-pad" />
      <Field label={t('people')} value={f.people} onChangeText={set('people')} keyboardType="number-pad" />
      <Row>
        <Field label={t('vehicle')} value={f.vehicle} onChangeText={set('vehicle')} style={{ minWidth: 150 }} />
        <Field label={t('plate')} value={f.plate} onChangeText={set('plate')} style={{ minWidth: 120 }} />
      </Row>
      <Field label={t('guide')} value={f.guideName} onChangeText={set('guideName')} />
      <Field label={`${t('route')} *`} value={f.route} onChangeText={set('route')} multiline placeholder={'Atar\nChinguetti\nOuadane'} />
      <Card>
        <H2>{t('emergencyContact')} *</H2>
        <Field label={t('contactName')} value={f.contactName} onChangeText={set('contactName')} />
        <Field label={t('phone')} value={f.contactPhone} onChangeText={set('contactPhone')} keyboardType="phone-pad" />
      </Card>
      <Row>
        <Field label={`${t('departAt')} — ${t('hoursFromNow')}`} value={f.departInH} onChangeText={set('departInH')} keyboardType="number-pad" style={{ minWidth: 140 }} />
        <Field label={`${t('expectedReturn')} — +h`} value={f.returnInH} onChangeText={set('returnInH')} keyboardType="number-pad" style={{ minWidth: 140 }} />
      </Row>
      <Button label={t('save')} icon="shield-checkmark-outline" onPress={save} disabled={busy} />
    </Screen>
  );
}
