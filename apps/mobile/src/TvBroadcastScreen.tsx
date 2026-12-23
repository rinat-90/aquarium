import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { listAquariums, request, type Aquarium } from './api';

type TvSession = {
  id: string;
  aquariumId: string;
  createdAt: string;
  expiresAt: string;
  isOnline: boolean;
  pausedAt?: string | null;
};
const colors = {
  bg: '#052d4b',
  panel: '#0d2e45',
  border: '#245675',
  white: '#f1f8ff',
  muted: '#a8c4d5',
  blue: '#168fe1',
};
const sessionsApi = () => request<{ sessions: TvSession[] }>('/api/tv/display/sessions');
const post = (path: string, body?: object) =>
  request<{ ok: boolean }>(path, {
    method: 'POST',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
function Action({
  label,
  onPress,
  disabled,
  secondary,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.secondary, disabled && { opacity: 0.45 }]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}
export function TvScreen() {
  const [sessions, setSessions] = useState<TvSession[]>([]);
  const [aquariums, setAquariums] = useState<Aquarium[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [aquariumId, setAquariumId] = useState('');
  const [pairingText, setPairingText] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPairing, setShowPairing] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const [tv, tanks] = await Promise.all([sessionsApi(), listAquariums()]);
      const active = tv.sessions.filter((s) => Date.parse(s.expiresAt) > Date.now());
      setSessions(active);
      setAquariums(tanks);
      setSelectedSessionId((previous) =>
        active.some((s) => s.id === previous) ? previous : (active[0]?.id ?? ''),
      );
      setAquariumId((previous) =>
        tanks.some((a) => a.id === previous) ? previous : (tanks[0]?.id ?? ''),
      );
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const selected = sessions.find((s) => s.id === selectedSessionId);
  const current = aquariums.find((a) => a.id === selected?.aquariumId);
  const extractCode = (value: string) => {
    const trimmed = value.trim();
    const match = trimmed.match(/\/tv\/pair\/([^/?#\s]+)/);
    if (match) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return '';
      }
    }
    return trimmed;
  };
  const act = async (operation: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError('');
    try {
      await operation();
      await refresh();
      Alert.alert('TV Broadcast', success);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const scanQr = async () => {
    if (!aquariumId) {
      Alert.alert('Choose an aquarium', 'Select an aquarium before scanning the TV QR code.');
      return;
    }
    if (!cameraPermission?.granted) {
      const permission = await requestCameraPermission();
      if (!permission.granted) {
        Alert.alert('Camera access required', 'Allow camera access to scan the TV QR code.');
        return;
      }
    }
    setScanLocked(false);
    setScannerOpen(true);
  };
  const onBarcodeScanned = ({ data }: { data: string }) => {
    if (scanLocked || busy) return;
    // Accept only the Drawarium TV pairing path, never arbitrary QR contents.
    let code = '';
    try {
      const url = new URL(data);
      const match = url.pathname.match(/^\/tv\/pair\/([^/]+)\/?$/);
      if (match && (url.protocol === 'https:' || url.protocol === 'http:'))
        code = decodeURIComponent(match[1]);
    } catch {
      /* not a valid pairing URL */
    }
    if (code.length < 32 || code.length > 512) {
      setScanLocked(true);
      Alert.alert(
        'Invalid TV QR code',
        'Scan the pairing QR code shown on your Drawarium TV screen.',
        [
          { text: 'Try again', onPress: () => setScanLocked(false) },
          { text: 'Cancel', style: 'cancel', onPress: () => setScannerOpen(false) },
        ],
      );
      return;
    }
    setScanLocked(true);
    setScannerOpen(false);
    setPairingText(data);
    void act(
      () => post(`/api/tv/pairing/${encodeURIComponent(code)}/approve`, { aquariumId }),
      'TV approved. Wait a moment for the TV to connect, then tap Refresh.',
    );
  };
  const pair = () => {
    if (selected) {
      Alert.alert(
        'TV already paired',
        'To change aquariums, use Switch to selected aquarium in Connected TVs. A pairing QR code can only be used once.',
      );
      return;
    }
    const code = extractCode(pairingText);
    if (code.length < 32 || code.length > 512 || !aquariumId) {
      Alert.alert(
        'Pairing link required',
        'Paste the full pairing link from your TV, then choose an aquarium.',
      );
      return;
    }
    void act(
      () => post(`/api/tv/pairing/${encodeURIComponent(code)}/approve`, { aquariumId }),
      'TV approved. Wait a moment for the TV to connect, then tap Refresh.',
    );
  };
  const stop = () => {
    if (!selected) return;
    Alert.alert('End TV broadcast?', 'The TV will disconnect from this aquarium.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End broadcast',
        style: 'destructive',
        onPress: () =>
          void act(
            () => post(`/api/tv/display/sessions/${encodeURIComponent(selected.id)}/revoke`),
            'Broadcast ended.',
          ),
      },
    ]);
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heading}>
          <Text style={{ fontSize: 34 }}>📺</Text>
          <View>
            <Text style={styles.title}>TV Broadcast</Text>
            <Text style={styles.muted}>Connect and control your aquarium on TV</Text>
          </View>
        </View>
        {loading ? (
          <ActivityIndicator color="#70caff" style={{ marginTop: 35 }} />
        ) : (
          <>
            {!!error && (
              <View style={styles.error}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            <View style={styles.panel}>
              <View style={styles.headingRow}>
                <Text style={styles.section}>Connected TVs</Text>
                <TouchableOpacity onPress={() => void refresh()} disabled={busy}>
                  <Text style={styles.link}>↻ Refresh</Text>
                </TouchableOpacity>
              </View>
              {sessions.length > 0 && (
                <TouchableOpacity onPress={() => setShowPairing((v) => !v)}>
                  <Text style={styles.link}>
                    {showPairing ? 'Hide new TV pairing' : '+ Pair another TV'}
                  </Text>
                </TouchableOpacity>
              )}
              {sessions.length === 0 ? (
                <Text style={styles.muted}>No paired TVs yet. After pairing, tap Refresh.</Text>
              ) : (
                <>
                  {sessions.map((session, i) => (
                    <TouchableOpacity
                      key={session.id}
                      onPress={() => {
                        setSelectedSessionId(session.id);
                        setAquariumId(session.aquariumId);
                      }}
                      style={[styles.choice, selectedSessionId === session.id && styles.selected]}
                    >
                      <Text style={styles.white}>
                        {selectedSessionId === session.id ? '◉' : '○'} TV {i + 1} ·{' '}
                        {aquariums.find((a) => a.id === session.aquariumId)?.name ?? 'Aquarium'}
                      </Text>
                      <Text style={styles.muted}>
                        {session.pausedAt ? 'Paused' : session.isOnline ? 'Online' : 'TV offline'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {!!selected && (
                    <>
                      <Text style={styles.muted}>Now showing: {current?.name ?? 'Aquarium'}</Text>
                      <Text style={styles.label}>Choose aquarium to display on this TV</Text>
                      {aquariums.map((a) => (
                        <TouchableOpacity
                          key={'switch-' + a.id}
                          onPress={() => setAquariumId(a.id)}
                          style={[styles.choice, aquariumId === a.id && styles.selected]}
                        >
                          <Text style={styles.white}>
                            {aquariumId === a.id ? '◉' : '○'} {a.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <Action
                        label={busy ? 'Working…' : 'Switch to selected aquarium'}
                        disabled={busy || !aquariumId || aquariumId === selected.aquariumId}
                        onPress={() =>
                          void act(
                            () =>
                              post(
                                `/api/tv/display/sessions/${encodeURIComponent(selected.id)}/switch`,
                                { aquariumId },
                              ),
                            'Aquarium switched.',
                          )
                        }
                      />
                      <Action
                        label={selected.pausedAt ? '▶ Resume Broadcast' : '⏸ Pause Broadcast'}
                        secondary
                        disabled={busy}
                        onPress={() =>
                          void act(
                            () =>
                              post(
                                `/api/tv/display/sessions/${encodeURIComponent(selected.id)}/${selected.pausedAt ? 'resume' : 'pause'}`,
                              ),
                            selected.pausedAt ? 'Broadcast resumed.' : 'Broadcast paused.',
                          )
                        }
                      />
                      <Action label="⏹ End Broadcast" secondary disabled={busy} onPress={stop} />
                    </>
                  )}
                </>
              )}
            </View>
            {(sessions.length === 0 || showPairing) && (
              <View style={styles.panel}>
                <Text style={styles.section}>Connect Your TV</Text>
                <Text style={styles.muted}>
                  {
                    '1. Open Drawarium on your TV and display its pairing QR code.\n2. Choose an aquarium below.\n3. Tap Scan TV QR Code and point your camera at the TV.'
                  }
                </Text>
                <Action
                  label="📷 Scan TV QR Code"
                  onPress={() => void scanQr()}
                  disabled={busy || !aquariumId}
                />
                <Text style={styles.muted}>Or paste a TV pairing link manually:</Text>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Paste TV pairing link"
                  placeholderTextColor="#7f9fb1"
                  value={pairingText}
                  onChangeText={setPairingText}
                />
                <Text style={styles.label}>Aquarium to display</Text>
                {aquariums.map((a) => (
                  <TouchableOpacity
                    accessibilityRole="radio"
                    accessibilityState={{ checked: aquariumId === a.id }}
                    key={a.id}
                    onPress={() => setAquariumId(a.id)}
                    style={[styles.choice, aquariumId === a.id && styles.selected]}
                  >
                    <Text style={styles.white}>
                      {aquariumId === a.id ? '◉' : '○'} {a.name}
                    </Text>
                  </TouchableOpacity>
                ))}
                {aquariums.length === 0 && (
                  <Text style={styles.muted}>Create an aquarium before connecting a TV.</Text>
                )}
                <Action
                  label={busy ? 'Connecting…' : 'Connect TV'}
                  onPress={pair}
                  disabled={busy || !aquariumId || !pairingText.trim()}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
      <Modal
        visible={scannerOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScannerOpen(false)}
      >
        <View style={styles.scannerRoot}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle}>Scan TV QR Code</Text>
            <TouchableOpacity
              accessibilityLabel="Close scanner"
              onPress={() => setScannerOpen(false)}
            >
              <Text style={styles.scannerClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.scannerHint}>Point your camera at the QR code on your TV.</Text>
          <View style={styles.cameraContainer}>
            {scannerOpen && cameraPermission?.granted && (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={scanLocked ? undefined : onBarcodeScanned}
              />
            )}
            <View pointerEvents="none" style={styles.scanFrame} />
          </View>
          <Text style={styles.scannerHint}>
            {scanLocked ? 'Connecting…' : 'Looking for TV QR code…'}
          </Text>
          <Action label="Cancel" secondary onPress={() => setScannerOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  scannerRoot: {
    flex: 1,
    backgroundColor: '#03182b',
    paddingTop: 75,
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 24,
  },
  scannerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scannerTitle: { color: colors.white, fontSize: 25, fontWeight: '800' },
  scannerClose: { color: colors.white, fontSize: 30, padding: 8 },
  scannerHint: { color: colors.muted, fontSize: 16, textAlign: 'center' },
  cameraContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanFrame: {
    width: '65%',
    aspectRatio: 1,
    borderColor: '#48c8fa',
    borderWidth: 4,
    borderRadius: 22,
  },
  root: { flex: 1, backgroundColor: colors.bg },
  page: { padding: 20, paddingBottom: 80, gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.white, fontSize: 25, fontWeight: '800' },
  section: { color: colors.white, fontSize: 20, fontWeight: '800', marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  white: { color: colors.white, fontWeight: '700' },
  label: { color: colors.white, fontWeight: '700', marginTop: 14 },
  panel: {
    backgroundColor: colors.panel,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 10,
  },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    color: colors.white,
    fontSize: 14,
    marginTop: 8,
  },
  choice: { padding: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 12, gap: 4 },
  selected: { borderColor: '#70caff', backgroundColor: '#15405d' },
  button: {
    backgroundColor: colors.blue,
    padding: 15,
    borderRadius: 12,
    marginTop: 8,
    alignItems: 'center',
  },
  secondary: { backgroundColor: '#244c67' },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  link: { color: '#70caff', fontWeight: '700' },
  error: { padding: 14, backgroundColor: '#5b2738', borderRadius: 12 },
  errorText: { color: '#fff' },
});
