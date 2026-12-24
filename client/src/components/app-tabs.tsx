import { useEffect, useState } from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { api } from '@/lib/api';

export default function AppTabs() {
  const { token } = useAuth();
  const [canManageWorlds, setCanManageWorlds] = useState(false);
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  useEffect(() => {
    let active = true;
    if (token) {
      void api.getAdminPermissions(token).then(result => {
        if (active) setCanManageWorlds(result.roles.includes('principal_admin'));
      }).catch(() => {
        if (active) setCanManageWorlds(false);
      });
    }
    return () => { active = false; };
  }, [token]);

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Início</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="island">
        <NativeTabs.Trigger.Label>Ilha</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sailboat.fill" md="sailing" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="encyclopedia">
        <NativeTabs.Trigger.Label>Dragopédia</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="books.vertical.fill" md="menu_book" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="breeding">
        <NativeTabs.Trigger.Label>Reprodução</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="heart.fill" md="favorite" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="eggs">
        <NativeTabs.Trigger.Label>Ovos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="oval.fill" md="egg" />
      </NativeTabs.Trigger>

      {token && canManageWorlds ? (
        <NativeTabs.Trigger name="admin">
          <NativeTabs.Trigger.Label>Admin</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="slider.horizontal.3" md="tune" />
        </NativeTabs.Trigger>
      ) : null}
    </NativeTabs>
  );
}
