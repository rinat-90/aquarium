import { StatusBar } from 'react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { WebView } from './AppWebView';
import { scanProcessorHtml } from './scanProcessorHtml';
import { saveScannedFish } from './api';

const TEMPLATES = [
  { id: 'clownfish', name: 'Clownfish', guide: require('./fish-template-guides/clownfish.png') },
  { id: 'angelfish', name: 'Angelfish', guide: require('./fish-template-guides/angelfish.png') },
  { id: 'goldfish', name: 'Goldfish', guide: require('./fish-template-guides/goldfish.png') },
  { id: 'blue-tang', name: 'Blue Tang', guide: require('./fish-template-guides/blue-tang.png') },
  { id: 'betta', name: 'Betta', guide: require('./fish-template-guides/betta.png') },
  { id: 'guppy', name: 'Guppy', guide: require('./fish-template-guides/guppy.png') },
] as const;

export default function ScanFishScreen({
  aquariumId,
  aquariumName,
  onBack,
  onSaved,
}: {
  aquariumId: string;
  aquariumName: string;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<'freehand' | 'template'>('freehand');
  const [species, setSpecies] = useState<string>('clownfish');
  const [headDirection, setHeadDirection] = useState<'left' | 'right'>('left');
  const [photo, setPhoto] = useState<string | null>(null);
  const [processed, setProcessed] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [processingInput, setProcessingInput] = useState<string | null>(null);
  const webview = useRef<WebView>(null);
  const jobId = useRef(0);
  const [jobKey, setJobKey] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const selected = TEMPLATES.find((t) => t.id === species) ?? TEMPLATES[0];
  const openCamera = async () => {
    try {
      if (!permission?.granted) {
        const result = await requestPermission();
        if (!result.granted) {
          Alert.alert(
            'Camera access needed',
            'Allow camera access in iPhone Settings to scan your drawing.',
          );
          return;
        }
      }
      setCameraOpen(true);
    } catch (e) {
      Alert.alert('Camera unavailable', String(e));
    }
  };
  const capture = async () => {
    if (capturing || !camera.current) return;
    setCapturing(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 1, skipProcessing: false });
      if (picture?.uri) {
        setPhoto(picture.uri);
        setProcessed(null);
        setCameraOpen(false);
      }
    } catch (e) {
      Alert.alert('Could not take photo', String(e));
    } finally {
      setCapturing(false);
    }
  };
  const choosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setPhoto(result.assets[0].uri);
        setProcessed(null);
        setCameraOpen(false);
      }
    } catch (e) {
      Alert.alert('Could not choose photo', String(e));
    }
  };
  // Every new image invalidates the previous asynchronous read and WebView job.
  useEffect(() => {
    const id = ++jobId.current;
    setProcessed(null);
    setProcessingInput(null);
    setJobKey(id);
    if (!photo || mode !== 'template') {
      setProcessing(false);
      return;
    }
    setProcessing(true);
    let cancelled = false;
    (async () => {
      try {
        const FS = await import('expo-file-system/legacy');
        const base64 = await FS.readAsStringAsync(photo, { encoding: FS.EncodingType.Base64 });
        if (!cancelled && id === jobId.current) {
          const mime = /\.png(?:\?|$)/i.test(photo) ? 'image/png' : 'image/jpeg';
          setProcessingInput(`data:${mime};base64,${base64}`);
        }
      } catch (e) {
        if (!cancelled && id === jobId.current) {
          setProcessing(false);
          Alert.alert('Unable to read photo', String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [photo, mode, species, retryCount]);
  const retryProcessing = () => {
    // Recreate the processor and restart the read, even for the same photo.
    setRetryCount((v) => v + 1);
  };

  const saveFish = async () => {
    if (!processed || processing || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await saveScannedFish(aquariumId, processed, headDirection);
      onSaved();
    } catch (e) {
      Alert.alert('Unable to save fish', e instanceof Error ? e.message : String(e));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const sendToProcessor = () => {
    if (!processingInput) return;
    webview.current?.injectJavaScript(
      `processIncoming(${JSON.stringify({ dataUri: processingInput, species })});true;`,
    );
  };
  const receiveProcessed = (event: { nativeEvent: { data: string } }) => {
    if (!processingInput || jobKey !== jobId.current) return;
    try {
      const result = JSON.parse(event.nativeEvent.data);
      if (result.type === 'processor-ready') {
        sendToProcessor();
        return;
      }
      if (result.ok) {
        setProcessed(result.result);
      } else
        Alert.alert(
          'Could not isolate the fish',
          result.error +
            '\nTry a clearer photo with dark outlines and no extra markings near the fish.',
        );
    } catch (e) {
      Alert.alert('Processing error', String(e));
    } finally {
      if (!event.nativeEvent.data.includes('processor-ready')) {
        setProcessing(false);
        setProcessingInput(null);
      }
    }
  };
  if (cameraOpen)
    return (
      <View style={s.cameraRoot}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
        <View pointerEvents="none" style={s.cameraOverlay}>
          <Text style={s.cameraTitle}>Align your {selected.name} drawing</Text>
          <Text style={s.cameraHint}>
            Fit the printed fish inside the guide. Keep the paper flat and well lit.
          </Text>
          <View style={s.frame}>
            {mode === 'template' && (
              <Image source={selected.guide} resizeMode="contain" style={s.guideOverlay} />
            )}
            <View style={[s.corner, s.tl]} />
            <View style={[s.corner, s.tr]} />
            <View style={[s.corner, s.bl]} />
            <View style={[s.corner, s.br]} />
          </View>
          <Text style={s.frameHint}>Keep all fins and the tail inside the frame</Text>
        </View>
        <View style={s.cameraActions}>
          <TouchableOpacity style={s.cameraSecondary} onPress={() => setCameraOpen(false)}>
            <Text style={s.white}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={capturing}
            style={s.shutterOuter}
            onPress={() => void capture()}
          >
            <View style={s.shutterInner} />
          </TouchableOpacity>
          <TouchableOpacity style={s.cameraSecondary} onPress={() => void choosePhoto()}>
            <Text style={s.white}>Photos</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  return (
    <ScrollView style={s.root} contentContainerStyle={s.body}>
      {/* DRAWARIUM_SCAN_HEADER_SAFE_AREA */}
      <View
        style={{
          height: Platform.OS === 'ios' ? 56 : (StatusBar.currentHeight ?? 24),
        }}
      />
      <TouchableOpacity onPress={onBack} style={s.back}>
        <Text style={s.white}>← Back</Text>
      </TouchableOpacity>
      <Text style={s.title}>Scan Drawing</Text>
      <Text style={s.muted}>📸 Bring your fish to life</Text>
      <Text style={[s.muted, { marginTop: 8 }]}>Destination: {aquariumName}</Text>
      <View style={s.switchRow}>
        {(['freehand', 'template'] as const).map((m) => (
          <TouchableOpacity
            key={m}
            style={[s.switch, mode === m && s.active]}
            onPress={() => {
              setMode(m);
              setPhoto(null);
              setProcessed(null);
            }}
          >
            <Text style={s.white}>
              {m === 'freehand' ? '✏️ Freehand Drawing' : '🐠 Fish Template'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {mode === 'template' && (
        <View style={s.panel}>
          <Text style={s.heading}>Choose your fish template</Text>
          <Text style={s.muted}>Select the fish you printed and colored.</Text>
          <View style={s.grid}>
            {TEMPLATES.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[s.species, species === t.id && s.selected]}
                onPress={() => {
                  setSpecies(t.id);
                  setPhoto(null);
                  setProcessed(null);
                }}
              >
                <Image source={t.guide} style={s.thumbnail} resizeMode="contain" />
                <Text style={s.white}>{t.name}</Text>
                {species === t.id && <Text style={s.selectedLabel}>✓ Selected</Text>}
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.muted}>
            The camera will display the matching fish outline to help you line up the drawing.
          </Text>
        </View>
      )}
      <View style={s.panel}>
        <Text style={s.heading}>{photo ? 'Review your photo' : 'Scan Paper Fish'}</Text>
        <Text style={s.muted}>
          {photo
            ? 'Check that the full fish is visible and sharp.'
            : 'Take a picture of your fish drawing on white paper. Keep the entire fish inside the guide.'}
        </Text>
        {photo && <Image source={{ uri: photo }} style={s.preview} resizeMode="contain" />}
        {processed && (
          <View style={s.resultSection}>
            <Text style={s.heading}>Fish Preview</Text>
            <Text style={s.muted}>
              Transparent background — full fish extracted from your drawing.
            </Text>
            <ImageBackground
              source={require('./fish-template-guides/checkerboard.png')}
              resizeMode="repeat"
              style={s.checkerboard}
            >
              <Image source={{ uri: processed }} style={s.resultImage} resizeMode="contain" />
            </ImageBackground>
          </View>
        )}
        {processed && (
          <Text style={s.selectedLabel}>
            ✓ Fish isolated with transparent background. This is the processed image, not the
            original photo.
          </Text>
        )}
        {processingInput && (
          <View style={{ height: 1, opacity: 0.01 }}>
            <WebView
              key={jobKey}
              ref={webview}
              originWhitelist={['*']}
              source={{ html: scanProcessorHtml }}
              onMessage={receiveProcessed}
              javaScriptEnabled
              scrollEnabled={false}
            />
          </View>
        )}
        {photo && mode === 'template' && processing && (
          <View style={s.processingBox}>
            <Text style={s.buttonText}>⏳ Preparing your fish…</Text>
          </View>
        )}
        {photo && mode === 'template' && !processing && !processed && (
          <TouchableOpacity style={s.button} onPress={retryProcessing}>
            <Text style={s.buttonText}>↻ Retry Processing</Text>
          </TouchableOpacity>
        )}
        {processed && (
          <View style={{ marginTop: 14 }}>
            <Text style={s.heading}>Which way is the fish facing?</Text>
            <View style={s.switchRow}>
              {(['left', 'right'] as const).map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[s.switch, headDirection === d && s.active]}
                  onPress={() => setHeadDirection(d)}
                >
                  <Text style={s.white}>{d === 'left' ? '← Head on left' : 'Head on right →'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        {processed && (
          <TouchableOpacity
            style={[s.button, saving && { opacity: 0.6 }]}
            disabled={saving}
            onPress={() => void saveFish()}
          >
            <Text style={s.buttonText}>{saving ? 'Saving fish…' : '🐟 Add to Aquarium'}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.button} onPress={() => void openCamera()}>
          <Text style={s.buttonText}>{photo ? '📷 Retake Photo' : '📷 Open Guided Camera'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.secondaryButton} onPress={() => void choosePhoto()}>
          <Text style={s.white}>🖼 Choose from Photos</Text>
        </TouchableOpacity>
        {photo && (
          <Text style={[s.muted, { marginTop: 14 }]}>
            {processed
              ? 'Your fish is ready! Tap Add to Aquarium to save it.'
              : processing
                ? 'Automatically removing the paper background…'
                : 'Fish extraction did not finish. Tap Retry Processing or retake the photo.'}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
const CORNER = {
  position: 'absolute' as const,
  width: 34,
  height: 34,
  borderColor: '#5be2f1',
  borderWidth: 0,
};
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#052d4b' },
  body: { padding: 18, paddingBottom: 60 },
  back: {
    alignSelf: 'flex-start',
    padding: 12,
    borderWidth: 1,
    borderColor: '#386b85',
    borderRadius: 12,
    marginBottom: 16,
  },
  title: { color: '#f1f8ff', fontSize: 27, fontWeight: '800' },
  heading: { color: '#f1f8ff', fontSize: 20, fontWeight: '800', marginBottom: 8 },
  muted: { color: '#a8c4d5', fontSize: 14, lineHeight: 21 },
  white: { color: '#f1f8ff', fontWeight: '700' },
  switchRow: { flexDirection: 'row', gap: 8, marginTop: 22 },
  switch: {
    flex: 1,
    padding: 13,
    alignItems: 'center',
    backgroundColor: '#183f59',
    borderRadius: 12,
  },
  active: { backgroundColor: '#168fc0' },
  panel: {
    backgroundColor: '#0a2940',
    borderWidth: 1,
    borderColor: '#245675',
    borderRadius: 18,
    padding: 16,
    marginTop: 18,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginVertical: 18 },
  species: {
    width: '47%',
    borderRadius: 12,
    padding: 9,
    alignItems: 'center',
    backgroundColor: '#142a40',
    borderWidth: 1,
    borderColor: '#34536a',
  },
  selected: { borderColor: '#60d9ed', backgroundColor: '#165473' },
  selectedLabel: { color: '#70e3ef', fontSize: 12, marginTop: 3 },
  thumbnail: { width: 105, height: 105, marginBottom: 6 },
  processingBox: {
    backgroundColor: '#165473',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  button: {
    backgroundColor: '#168fe1',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: { color: 'white', fontWeight: '800', fontSize: 16 },
  secondaryButton: {
    backgroundColor: '#183f59',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  preview: {
    width: '100%',
    height: 230,
    marginVertical: 14,
    backgroundColor: '#eef3f6',
    borderRadius: 12,
  },
  resultSection: { marginTop: 16 },
  checkerboard: {
    marginTop: 12,
    width: '100%',
    height: 310,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#dbeafe',
  },
  resultImage: { width: '94%', height: '94%' },
  cameraRoot: { flex: 1, backgroundColor: '#000' },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingBottom: 95,
  },
  cameraTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: 'white',
    textAlign: 'center',
    textShadowColor: '#000',
    textShadowRadius: 8,
  },
  cameraHint: {
    color: 'white',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
    textShadowColor: '#000',
    textShadowRadius: 8,
  },
  frame: {
    width: '100%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    borderRadius: 10,
    backgroundColor: 'rgba(4,35,50,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideOverlay: { width: '100%', height: '100%', opacity: 0.65 },
  frameHint: {
    color: 'white',
    textAlign: 'center',
    marginTop: 14,
    textShadowColor: '#000',
    textShadowRadius: 8,
  },
  corner: { ...CORNER },
  tl: { top: -2, left: -2, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 10 },
  tr: { top: -2, right: -2, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 10 },
  bl: {
    bottom: -2,
    left: -2,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderBottomLeftRadius: 10,
  },
  br: {
    bottom: -2,
    right: -2,
    borderBottomWidth: 5,
    borderRightWidth: 5,
    borderBottomRightRadius: 10,
  },
  cameraActions: {
    position: 'absolute',
    bottom: 35,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  cameraSecondary: {
    padding: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    minWidth: 78,
    alignItems: 'center',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'white' },
});
