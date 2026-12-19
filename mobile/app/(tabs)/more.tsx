import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { prefetchOfflinePack } from '@/src/api';
import { LANGS, useI18n, type TKey } from '@/src/i18n';
import { useSession } from '@/src/session';
import { Button, C, Card, Chip, H2, Icon, P, Row, Screen, type IconName } from '@/src/ui';
import { notify } from '@/src/util';

const LINKS: { key: TKey; icon: IconName; href: Href }[] = [
  { key: 'planner', icon: 'map-outline', href: '/planner' },
  { key: 'guides', icon: 'person-outline', href: '/directory?kind=guides' },
  { key: 'agencies', icon: 'briefcase-outline', href: '/directory?kind=agencies' },
  { key: 'hosts', icon: 'bonfire-outline', href: '/directory?kind=hosts' },
  { key: 'crafts', icon: 'color-palette-outline', href: '/directory?kind=crafts' },
  { key: 'services', icon: 'business-outline', href: '/directory?kind=services' },
  { key: 'passport', icon: 'ribbon-outline', href: '/passport' },
  { key: 'practicalInfo', icon: 'information-circle-outline', href: '/info' },
  { key: 'roads', icon: 'car-outline', href: '/roads' },
  { key: 'report', icon: 'flag-outline', href: '/report' },
  { key: 'survey', icon: 'happy-outline', href: '/report?type=satisfaction' },
];

export default function More() {
  const { t, lang, setLang } = useI18n();
  const { user, logout } = useSession();
  const [busy, setBusy] = useState(false);

  return (
    <Screen>
      <H2>{t('account')}</H2>
      <Card>
        {user ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <P style={{ fontWeight: '700' }}>{user.name}</P>
            <Button label={t('logout')} tone="ghost" onPress={logout} />
          </Row>
        ) : null}
        {user ? (
          <Button label={t('deleteAccount')} tone="ghost" icon="trash-outline" onPress={() => router.push('/delete-account')} />
        ) : (
          <Button label={`${t('login')} / ${t('register')}`} onPress={() => router.push('/auth')} />
        )}
      </Card>

      <H2>{t('language')}</H2>
      <Row>
        {LANGS.map((l) => (
          <Chip
            key={l.code}
            label={l.name}
            active={lang === l.code}
            onPress={async () => {
              if (await setLang(l.code)) notify(t('language'), t('restartForDirection'));
            }}
          />
        ))}
      </Row>

      <H2>{t('more')}</H2>
      {LINKS.map((l, i) => (
        <Card key={l.key} index={i} onPress={() => router.push(l.href)}>
          <Row>
            <Icon name={l.icon} color={C.accent} />
            <P style={{ fontWeight: '600' }}>{t(l.key)}</P>
          </Row>
        </Card>
      ))}

      <Button
        label={t('downloadOffline')}
        icon="download-outline"
        tone="ghost"
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          await prefetchOfflinePack();
          setBusy(false);
          notify(t('downloaded'));
        }}
      />
    </Screen>
  );
}
