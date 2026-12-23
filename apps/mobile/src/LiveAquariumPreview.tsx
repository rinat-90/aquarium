import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import WebView, { type WebViewMessageEvent } from './AppWebView';
import { Aquarium, DEFAULT_APPEARANCE, getFishTextureDataUri } from './api';

const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'http://localhost:5173').replace(/\/$/, '');
type Props = { aquarium: Aquarium; appearance?: Aquarium['appearance']; feedSequence?: number };

export function AquariumCanvas({
  aquarium,
  appearance,
  feedSequence = 0,
  fullscreen = false,
}: Props & { fullscreen?: boolean }) {
  const webRef = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [textures, setTextures] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    setTextures({});
    const textured = (aquarium.fish ?? []).filter((f) => f.species === 'drawn' || !!f.paintKey);
    void Promise.all(
      textured.map(async (f) => {
        try {
          const data = await getFishTextureDataUri(f.id);
          if (active) setTextures((prev) => ({ ...prev, [f.id]: data }));
        } catch (error) {
          console.warn('[Drawarium] Fish texture unavailable', f.id, error);
        }
      }),
    );
    return () => {
      active = false;
    };
  }, [aquarium.id, aquarium.fish]);
  const payload = useMemo(
    () => ({
      appearance: { ...DEFAULT_APPEARANCE, ...(appearance ?? aquarium.appearance ?? {}) },
      feedSequence,
      fish: (aquarium.fish ?? []).flatMap<
        | {
            id: string;
            name: string;
            size: number;
            createdAt: string;
            type: 'drawn';
            image: string;
            headDirection?: 'left' | 'right' | null;
          }
        | {
            id: string;
            name: string;
            size: number;
            createdAt: string;
            type: '3d';
            model: string;
            bodyColor: string;
            finColor: string;
            paintImage?: string;
          }
      >((f) => {
        const base = {
          id: f.id,
          name: f.name,
          size: f.size || 1,
          createdAt: f.createdAt || new Date(0).toISOString(),
        };
        if (f.species === 'drawn') {
          return textures[f.id]
            ? [{ ...base, type: 'drawn', image: textures[f.id], headDirection: f.headDirection }]
            : [];
        }
        return [
          {
            ...base,
            type: '3d',
            model:
              f.species === 'angelfish'
                ? 'angelfish'
                : f.species === 'guppy'
                  ? 'guppy'
                  : f.species === 'finny'
                    ? 'finny'
                    : 'basic',
            bodyColor: f.bodyColor || '#4c9bea',
            finColor: f.finColor || '#2d78d4',
            ...(textures[f.id] ? { paintImage: textures[f.id] } : {}),
          },
        ];
      }),
    }),
    [aquarium, appearance, textures, feedSequence],
  );
  const send = useCallback(() => {
    const encoded = JSON.stringify(JSON.stringify(payload));
    webRef.current?.injectJavaScript(
      `document.dispatchEvent(new CustomEvent('finny-native-preview', { detail: ${encoded} })); true;`,
    );
  }, [payload]);
  const onMessage = (event: WebViewMessageEvent) => {
    if (event.nativeEvent.data === 'ready') {
      setReady(true);
      send();
    }
  };
  useEffect(() => {
    if (ready) send();
  }, [ready, send]);
  return (
    <View style={[styles.canvas, fullscreen && styles.fullCanvas]}>
      <WebView
        ref={webRef}
        source={{ uri: `${WEB_URL}/native-preview` }}
        onMessage={onMessage}
        originWhitelist={[WEB_URL]}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        style={styles.web}
        onLoadStart={() => setReady(false)}
        onError={() => setReady(false)}
      />
      {!ready && (
        <View style={styles.loading}>
          <ActivityIndicator color="#7cdcff" />
          <Text style={styles.loadingText}>Loading aquarium…</Text>
        </View>
      )}
    </View>
  );
}

export function LiveAquariumPreview(props: Props) {
  const [expanded, setExpanded] = useState(false);
  const [showFish, setShowFish] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const closeFullscreen = () => {
    setExpanded(false);
    setShowFish(false);
    setSelectedId(null);
  };
  const fish = props.aquarium.fish ?? [];
  const selected = fish.find((f) => f.id === selectedId);
  return (
    <View style={styles.wrapper}>
      <AquariumCanvas {...props} />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open aquarium full screen"
        onPress={() => setExpanded(true)}
        style={styles.expand}
      >
        <Text style={styles.expandText}>⛶ Full screen</Text>
      </TouchableOpacity>
      <Modal
        visible={expanded}
        animationType="slide"
        onRequestClose={closeFullscreen}
        presentationStyle="fullScreen"
        statusBarTranslucent
      >
        <SafeAreaView style={styles.modal}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              <Text style={styles.title} numberOfLines={1}>
                {props.aquarium.name}
              </Text>
              <Text style={styles.subtitle}>{fish.length} fish swimming</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={closeFullscreen}
              style={styles.headerButton}
            >
              <Text style={styles.headerButtonText}>✕ Close</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.stage}>
            <AquariumCanvas {...props} fullscreen />
          </View>
          <View style={styles.bottom}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setShowFish((v) => !v);
                setSelectedId(null);
              }}
              style={styles.fishButton}
            >
              <Text style={styles.fishButtonText}>
                {showFish ? 'Hide fish' : '🐠 Meet your fish'}
              </Text>
            </TouchableOpacity>
            {showFish && (
              <ScrollView style={styles.fishList} contentContainerStyle={styles.fishListContent}>
                {fish.length === 0 && (
                  <Text style={styles.subtitle}>
                    No fish yet. Add one from the aquarium editor.
                  </Text>
                )}
                {fish.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedId(f.id)}
                    style={[styles.fishItem, selectedId === f.id && styles.fishSelected]}
                  >
                    <Text style={styles.fishEmoji}>{f.species === 'drawn' ? '🎨' : '🐟'}</Text>
                    <View style={styles.fishItemText}>
                      <Text style={styles.fishName}>{f.name}</Text>
                      <Text style={styles.subtitle}>
                        {f.species === 'drawn' ? 'Your scanned or drawn fish' : f.species}
                      </Text>
                    </View>
                    <Text style={styles.subtitle}>›</Text>
                  </TouchableOpacity>
                ))}
                {selected && (
                  <View style={styles.details}>
                    <Text style={styles.fishName}>{selected.name}</Text>
                    <Text style={styles.subtitle}>
                      Type: {selected.species === 'drawn' ? 'Hand-drawn fish' : selected.species}
                    </Text>
                    <Text style={styles.subtitle}>Size: {selected.size ?? 1}</Text>
                    {selected.headDirection && (
                      <Text style={styles.subtitle}>Head direction: {selected.headDirection}</Text>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative' },
  canvas: { height: 210, overflow: 'hidden', borderRadius: 14, backgroundColor: '#00162c' },
  fullCanvas: { height: '100%', flex: 1, borderRadius: 0 },
  web: { flex: 1, backgroundColor: 'transparent' },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00162c',
  },
  loadingText: { color: '#b5d3e7', marginTop: 8, fontSize: 12 },
  expand: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#062a42df',
    borderWidth: 1,
    borderColor: '#4386a9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  expandText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  modal: { flex: 1, backgroundColor: '#00162c' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#082b42',
  },
  headerTitle: { flex: 1 },
  title: { color: '#fff', fontSize: 19, fontWeight: '800' },
  subtitle: { color: '#b5d3e7', fontSize: 12, marginTop: 3 },
  headerButton: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: '#184e6c',
    borderRadius: 10,
  },
  headerButtonText: { color: '#fff', fontWeight: '700' },
  stage: { flex: 1, minHeight: 120 },
  bottom: { backgroundColor: '#082b42', paddingHorizontal: 16, paddingVertical: 10 },
  fishButton: { backgroundColor: '#176f9d', padding: 12, borderRadius: 12, alignItems: 'center' },
  fishButtonText: { color: '#fff', fontWeight: '800' },
  fishList: { maxHeight: 260, marginTop: 10 },
  fishListContent: { paddingBottom: 10 },
  fishItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 12,
    marginBottom: 5,
    backgroundColor: '#103a54',
  },
  fishSelected: { borderWidth: 1, borderColor: '#7cdcff' },
  fishEmoji: { fontSize: 23, marginRight: 12 },
  fishItemText: { flex: 1 },
  fishName: { color: '#fff', fontSize: 15, fontWeight: '700' },
  details: { padding: 12, borderRadius: 12, backgroundColor: '#17465f', gap: 4 },
});
