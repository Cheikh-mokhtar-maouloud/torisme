import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { send } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import { Button, C, Card, Chip, Field, H2, P, Row, Screen } from '@/src/ui';
import { money, notify } from '@/src/util';

type Booking = { _id: string; amount: number };
type PayResult = { reference: string; status: string; instructions?: string; redirectUrl?: string; sandbox: boolean };

const PROVIDERS = [
  { id: 'bankily', label: 'Bankily' },
  { id: 'masrvi', label: 'Masrvi' },
  { id: 'sedad', label: 'Sedad' },
  { id: 'card', label: 'Visa / Mastercard' },
] as const;

/**
 * Two steps: 1) create the booking (the server computes the price), 2) pay with local mobile money or a card.
 * In development the payment providers run in sandbox mode and the payment can be simulated.
 */
export default function Book() {
  const { type, id, tourId, price, max } = useLocalSearchParams<{ type: 'guide' | 'host' | 'tour'; id: string; tourId?: string; price?: string; max?: string }>();
  const { t } = useI18n();
  const { user } = useSession();
  const [date, setDate] = useState(new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10));
  const [nights, setNights] = useState('1');
  const [guests, setGuests] = useState('1');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]['id']>('bankily');
  const [phone, setPhone] = useState('');
  const [pay, setPay] = useState<PayResult | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <Screen>
        <P>{t('needLogin')}</P>
        <Button label={t('login')} onPress={() => router.push('/auth')} />
      </Screen>
    );
  }

  const n = Math.max(1, Number(nights) || 1);
  const g = Math.max(1, Math.min(Number(guests) || 1, Number(max) || 50));
  const estimate = Number(price || 0) * (type === 'tour' ? g : type === 'host' ? n * g : n);

  async function create() {
    setBusy(true);
    try {
      const start = new Date(`${date}T09:00:00`);
      const b = await send<Booking>('/api/bookings', 'POST', {
        itemType: type, itemId: id, tourId,
        startDate: start.toISOString(),
        endDate: type === 'tour' ? undefined : new Date(start.getTime() + n * 864e5).toISOString(),
        guests: g,
      });
      setBooking(b);
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function startPayment() {
    if (!booking) return;
    setBusy(true);
    try {
      const r = await send<PayResult>('/api/payments/initiate', 'POST', { bookingId: booking._id, provider, payerPhone: provider === 'card' ? undefined : phone });
      setPay(r);
      if (r.redirectUrl) Linking.openURL(r.redirectUrl);
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function simulate() {
    if (!pay) return;
    await send('/api/payments/sandbox', 'POST', { reference: pay.reference });
    notify(t('thanks'), t('bookingCreated'));
    router.back();
  }

  return (
    <Screen>
      {!booking ? (
        <>
          <Field label={t('date')} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          {type !== 'tour' && <Field label={type === 'host' ? t('nights') : t('days')} value={nights} onChangeText={setNights} keyboardType="number-pad" />}
          {type !== 'guide' && <Field label={t('guests')} value={guests} onChangeText={setGuests} keyboardType="number-pad" />}
          <Card><P style={{ fontWeight: '700', fontSize: 18, color: C.accent }}>≈ {money(estimate)}</P></Card>
          <Button label={t('book')} onPress={create} disabled={busy} />
        </>
      ) : (
        <>
          <Card>
            <P style={{ fontWeight: '700' }}>{t('bookingCreated')}</P>
            <P style={{ fontSize: 20, fontWeight: '800', color: C.accent }}>{money(booking.amount)}</P>
          </Card>
          <H2>{t('payWith')}</H2>
          <Row>{PROVIDERS.map((p) => <Chip key={p.id} label={p.label} active={provider === p.id} onPress={() => setProvider(p.id)} />)}</Row>
          {provider !== 'card' && <Field label={t('payerPhone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />}
          <Button label={t('pay')} icon="card-outline" onPress={startPayment} disabled={busy || (provider !== 'card' && phone.length < 8)} />
          {pay && (
            <Card>
              <P style={{ fontWeight: '700' }}>{t('paymentStarted')}</P>
              {!!pay.instructions && <P>{pay.instructions}</P>}
              <P muted>Ref: {pay.reference}</P>
              {pay.sandbox && <Button label="✓ Sandbox" tone="ok" onPress={simulate} />}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
