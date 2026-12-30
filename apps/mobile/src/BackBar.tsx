import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from './config';

export function BackBar({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.button} hitSlop={8}>
        <Svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke={COLORS.text}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Path d="M19 12H5m6-6-6 6 6 6" />
        </Svg>
        <Text style={styles.text}>Back</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingHorizontal: 10, backgroundColor: COLORS.wall },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  text: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
});
