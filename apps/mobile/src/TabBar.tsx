import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS } from './config';
import { TABS, type TabIcon } from './tabs';

/** The drawings of apps/web/src/components/ui/Icon.tsx. */
const DRAWINGS: Record<TabIcon, React.ReactNode> = {
  aquarium: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2.5" />
      <Path d="M3 9.5c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1" />
    </>
  ),
  album: (
    <>
      <Path d="M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2Z" />
      <Path d="M12 6.5V20" />
    </>
  ),
  fish: (
    <>
      <Path d="M7 12c2.3-3.8 5.4-5.7 9-5.7 2.7 0 4.5 2.6 5 5.7-.5 3.1-2.3 5.7-5 5.7-3.6 0-6.7-1.9-9-5.7Z" />
      <Path d="M7 12 2.5 7.5v9L7 12Z" />
      <Path d="M16.5 10.5h.01" strokeWidth="2.8" />
    </>
  ),
  tv: (
    <>
      <Rect x="2.5" y="4.5" width="19" height="12.5" rx="2" />
      <Path d="M8 20.5h8" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="4.2" />
      <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
};

type Props = { path: string; bottom: number; onOpen: (path: string) => void };

export function TabBar({ path, bottom, onOpen }: Props) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(6, bottom) }]} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const open = tab.path === path;
        const color = open ? COLORS.accent : COLORS.muted;
        return (
          <Pressable
            key={tab.path}
            accessibilityRole="tab"
            accessibilityState={{ selected: open }}
            onPress={() => onOpen(tab.path)}
            style={styles.tab}
          >
            <Svg
              width={24}
              height={24}
              viewBox="0 0 24 24"
              fill="none"
              stroke={color}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {DRAWINGS[tab.icon]}
            </Svg>
            <Text style={[styles.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 6,
    paddingHorizontal: 8,
    backgroundColor: COLORS.wallDeep,
  },
  tab: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 12, fontWeight: '600' },
});
