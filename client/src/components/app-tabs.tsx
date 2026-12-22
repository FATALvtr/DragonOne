import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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

      <NativeTabs.Trigger name="breeding">
        <NativeTabs.Trigger.Label>Reprodução</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="heart.fill" md="favorite" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="eggs">
        <NativeTabs.Trigger.Label>Ovos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="oval.fill" md="egg" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
