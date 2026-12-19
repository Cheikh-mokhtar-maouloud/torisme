import { router } from 'expo-router';
import { useState } from 'react';
import { send } from '@/src/api';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import { Button, Field, P, Screen } from '@/src/ui';
import { notify } from '@/src/util';

/** Right to erasure: the tourist deletes their account and personal data. */
export default function DeleteAccount() {
  const { t } = useI18n();
  const { logout } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await send('/api/auth/me', 'DELETE', { password });
      await logout();
      notify(t('deleted'));
      router.replace('/');
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <P>{t('deleteInfo')}</P>
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry />
      <Button label={t('deleteAccount')} tone="danger" icon="trash-outline" onPress={confirm} disabled={busy || !password} />
    </Screen>
  );
}
