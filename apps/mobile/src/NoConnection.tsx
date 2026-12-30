import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from './config';

export function NoConnection({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.page}>
      <Text style={styles.title} accessibilityRole="header">
        No connection
      </Text>
      <Text style={styles.text}>
        Your aquariums are safe. Check the internet on this device and try again.
      </Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 32,
    backgroundColor: COLORS.wall,
  },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '700' },
  text: { color: COLORS.muted, fontSize: 16, lineHeight: 23, textAlign: 'center', maxWidth: 360 },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 28,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
  },
  buttonText: { color: COLORS.onAccent, fontSize: 16, fontWeight: '700' },
});
