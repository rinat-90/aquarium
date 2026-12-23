import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from './AppWebView';
import { getAquarium, saveScannedFish } from './api';

type Props = {
  aquariumId: string;
  aquariumName: string;
  onBack: () => void;
  onSaved: () => void;
};

type DrawMessage =
  | { type: 'draw-fish:save'; image: string; size: number; headDirection: 'left' | 'right' }
  | { type: 'draw-fish:cancel' };

export default function DrawFishScreen({ aquariumId, aquariumName, onBack, onSaved }: Props) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const webRef = useRef<WebView>(null);

  React.useEffect(() => {
    let active = true;
    getAquarium(aquariumId)
      .then((a) => {
        if (!active) return;
        const used = a.fish.reduce((sum, fish) => sum + (fish.size ?? 1) ** 2, 0);
        setRemaining(Math.max(0, 30 - used));
      })
      .catch((e) => {
        if (active) Alert.alert('Unable to load aquarium', String(e));
      });
    return () => {
      active = false;
    };
  }, [aquariumId]);

  const url = useMemo(() => {
    const base = (
      process.env.EXPO_PUBLIC_DRAW_WEB_URL ||
      process.env.EXPO_PUBLIC_WEB_URL ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    return `${base}/native/draw-fish?remainingCapacity=${remaining ?? 0}`;
  }, [remaining]);

  const receive = async (event: { nativeEvent: { data: string } }) => {
    let message: DrawMessage;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (message.type === 'draw-fish:cancel') {
      if (!savingRef.current) onBack();
      return;
    }
    if (message.type !== 'draw-fish:save' || savingRef.current) return;
    if (
      !/^data:image\/png;base64,/.test(message.image) ||
      !Number.isFinite(message.size) ||
      message.size < 0.5 ||
      message.size > 2 ||
      !['left', 'right'].includes(message.headDirection)
    ) {
      Alert.alert('Invalid drawing', 'Please try drawing your fish again.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await saveScannedFish(aquariumId, message.image, message.headDirection, message.size);
      onSaved();
    } catch (e) {
      Alert.alert('Unable to save fish', e instanceof Error ? e.message : String(e));
      webRef.current?.injectJavaScript(
        "window.dispatchEvent(new Event('draw-fish:save-failed'));true;",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (remaining === null)
    return (
      <View style={s.root}>
        <ActivityIndicator color="#70caff" size="large" />
        <Text style={s.subtitle}>Loading aquarium…</Text>
      </View>
    );

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={onBack} disabled={saving}>
          <Text style={s.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.title} numberOfLines={1}>
          {aquariumName}
        </Text>
      </View>
      <WebView
        ref={webRef}
        source={{ uri: url }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled
        onMessage={receive}
        onError={(e: { nativeEvent: { description: string } }) =>
          Alert.alert('Drawing editor unavailable', e.nativeEvent.description)
        }
        style={{ flex: 1, backgroundColor: '#052d4b' }}
      />
      {saving && (
        <View style={s.overlay}>
          <ActivityIndicator color="#fff" />
          <Text style={s.subtitle}>Saving your fish…</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#052d4b' },
  header: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    backgroundColor: '#05283e',
  },
  back: { color: '#fff', fontSize: 16, fontWeight: '700' },
  title: { color: '#a8c4d5', fontSize: 15, flex: 1 },
  subtitle: { color: '#a8c4d5', textAlign: 'center', marginTop: 12 },
  overlay: {
    position: 'absolute',
    top: 54,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#001a2cbb',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
