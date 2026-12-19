import { router } from 'expo-router';
import { useState } from 'react';
import { useI18n } from '@/src/i18n';
import { useSession } from '@/src/session';
import { Button, Chip, Field, Row, Screen } from '@/src/ui';
import { notify } from '@/src/util';

export default function Auth() {
  const { t, lang } = useI18n();
  const { login, register } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [f, setF] = useState({ name: '', login: '', password: '', nationality: '' });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (mode === 'login') await login(f.login.trim(), f.password);
      else await register({ name: f.name, login: f.login.trim(), password: f.password, nationality: f.nationality || undefined, language: lang });
      router.back();
    } catch (e) {
      notify(t('error'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Row>
        <Chip label={t('login')} active={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label={t('register')} active={mode === 'register'} onPress={() => setMode('register')} />
      </Row>
      {mode === 'register' && <Field label={t('name')} value={f.name} onChangeText={set('name')} />}
      <Field label={t('emailOrPhone')} value={f.login} onChangeText={set('login')} autoCapitalize="none" keyboardType="email-address" />
      <Field label={t('password')} value={f.password} onChangeText={set('password')} secureTextEntry />
      {mode === 'register' && <Field label={t('nationality')} value={f.nationality} onChangeText={set('nationality')} />}
      <Button label={mode === 'login' ? t('login') : t('register')} onPress={submit} disabled={busy} />
    </Screen>
  );
}
