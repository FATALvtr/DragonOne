import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';
import { MaxContentWidth, Spacing } from '@/constants/theme';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton>Início</TabButton>
          </TabTrigger>
          <TabTrigger name="island" href="/island" asChild>
            <TabButton>Ilha</TabButton>
          </TabTrigger>
          <TabTrigger name="breeding" href="/breeding" asChild>
            <TabButton>Reprodução</TabButton>
          </TabTrigger>
          <TabTrigger name="eggs" href="/eggs" asChild>
            <TabButton>Ovos</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'>;

export function TabButton({ children, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable {...props} style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
      <View style={[styles.tabButtonView, isFocused ? styles.tabButtonFocused : null]}>
        <Text style={[styles.tabLabel, isFocused ? styles.tabLabelFocused : null]}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <View style={styles.innerContainer}>
        <Text style={styles.brandText}>DRAGON ONE</Text>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexWrap: 'wrap',
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
  },
  brandText: {
    marginRight: 'auto',
    color: DragonColors.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    backgroundColor: DragonColors.surfaceRaised,
  },
  tabButtonFocused: {
    backgroundColor: DragonColors.surfaceStrong,
  },
  tabLabel: {
    color: DragonColors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  tabLabelFocused: {
    color: DragonColors.text,
  },
});
