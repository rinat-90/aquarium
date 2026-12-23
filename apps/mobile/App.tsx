import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Aquarium,
  Session,
  restoreCookie,
  getSession,
  signIn,
  signUp,
  signOut,
  listAquariums,
  getAquarium,
  markAquariumOpened,
  createAquarium,
} from './src/api';
import AquariumControls from './src/AquariumControls';
import ScanFishScreen from './src/ScanFishScreen';
import DrawFishScreen from './src/DrawFishScreen';
import AquariumSettings from './src/AquariumSettings';
import ThemePreview from './src/ThemePreview';
import CreateAquariumModal, { StartingPoint } from './src/CreateAquariumModal';
import { DEFAULT_APPEARANCE, saveAquariumAppearance } from './src/api';
import { RemoteScreen, CreateFishScreen, TvScreen, ProfileScreen } from './src/FinnyScreens';

type Tab = 'Aquariums' | 'Create Fish' | 'TV' | 'Profile';
type Screen = 'remote' | 'edit' | 'settings';
const NAV: { label: Tab; icon: string }[] = [
  { label: 'Aquariums', icon: '≋' },
  { label: 'Create Fish', icon: '🐟' },
  { label: 'TV', icon: '◉' },
  { label: 'Profile', icon: '♙' },
];
const THEME: { [key: string]: { name: string; water: string; scenery: string } } = {
  'sunny-reef': { name: 'Sunny Reef', water: '#097cb8', scenery: '🪸  🪨  🪸' },
  'ocean-garden': { name: 'Ocean Garden', water: '#096b89', scenery: '🌿  🌱  🌿' },
  'midnight-sea': { name: 'Midnight Sea', water: '#112c68', scenery: '🌿  ✨  🌱' },
  'magic-lagoon': { name: 'Magic Lagoon', water: '#57368f', scenery: '🍄  ✨  🍄' },
};
const COLORS = {
  bg: '#052d4b',
  panel: '#0a2940',
  border: '#1a4765',
  muted: '#a9bfd2',
  white: '#f3f8ff',
};
export default function App() {
  const [tab, setTab] = useState<Tab>('Aquariums');
  const [session, setSession] = useState<Session>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [error, setError] = useState('');
  const [aquariums, setAquariums] = useState<Aquarium[]>([]);
  const [selected, setSelected] = useState<Aquarium | null>(null);
  const [screen, setScreen] = useState<Screen>('remote');
  const [fishAquarium, setFishAquarium] = useState<string | null>(null);
  const [scanAquarium, setScanAquarium] = useState<string | null>(null);
  const [drawAquarium, setDrawAquarium] = useState<string | null>(null);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const refresh = useCallback(async () => {
    try {
      setAquariums(await listAquariums());
      setError('');
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    }
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await restoreCookie();
        const s = await getSession();
        if (!alive) return;
        setSession(s);
        if (s?.user) await refresh();
      } catch (e) {
        if (alive) setError(String(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [refresh]);
  const submitAuth = async () => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'sign-in') await signIn(email.trim(), password);
      else await signUp(name.trim(), email.trim(), password);
      const s = await getSession();
      if (!s?.user) throw new Error('No active session');
      setSession(s);
      await refresh();
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch (e) {
      console.warn('Sign-out request failed', e);
    } finally {
      setSession(null);
      setAquariums([]);
      setSelected(null);
      setTab('Aquariums');
      setPassword('');
      setMode('sign-in');
      setError('');
      setBusy(false);
    }
  };
  const addAquarium = () => setCreateVisible(true);
  const submitNewAquarium = async (value: string, startingPoint: StartingPoint) => {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      const created = await createAquarium(value.trim());
      if (startingPoint === 'starter') {
        try {
          await saveAquariumAppearance(created.id, {
            ...DEFAULT_APPEARANCE,
            themeId: 'sunny-reef',
            background: 'coral',
            decorations: ['rocks', 'green-plants', 'red-coral'],
            lighting: 'sunny',
          });
        } catch (e) {
          Alert.alert(
            'Aquarium created',
            'The aquarium was created, but the starter theme could not be applied. You can choose a theme in Edit.',
          );
        }
      }
      await refresh();
      setCreateVisible(false);
      const fresh = await getAquarium(created.id);
      setSelected(fresh);
      setScreen('edit');
      setTab('Aquariums');
    } catch (e) {
      Alert.alert('Unable to create aquarium', String(e));
    } finally {
      setBusy(false);
    }
  };
  const openAquarium = async (id: string, next: Screen) => {
    try {
      setBusy(true);
      setSelected(await getAquarium(id));
      setScreen(next);
      // It only decides what the web dashboard shows first.
      markAquariumOpened(id).catch(() => {});
    } catch (e) {
      Alert.alert('Unable to open aquarium', String(e));
    } finally {
      setBusy(false);
    }
  };
  const closeAquarium = () => {
    setSelected(null);
    void refresh();
  };
  const selectTab = (next: Tab) => {
    setScanAquarium(null);
    setDrawAquarium(null);
    if (next === 'Create Fish') setFishAquarium(null);
    setTab(next);
    setSelected(null);
    if (next === 'Aquariums' || next === 'Create Fish') void refresh();
  };
  const aquariumList = (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
    >
      <View style={styles.headingRow}>
        <View>
          <Text style={styles.heading}>My Aquariums</Text>
          <Text style={styles.subtitle}>{aquariums.length} aquariums</Text>
        </View>
        <TouchableOpacity style={styles.plusButton} onPress={addAquarium}>
          <Text style={styles.plus}>＋</Text>
        </TouchableOpacity>
      </View>
      {aquariums.map((a) => {
        const id = a.appearance?.themeId || a.themeId || 'sunny-reef';
        const theme = THEME[id] || THEME['sunny-reef'];
        return (
          <View key={a.id} style={styles.card}>
            <TouchableOpacity
              onPress={() => openAquarium(a.id, 'remote')}
              style={[styles.preview, { backgroundColor: theme.water }]}
            >
              <ThemePreview aquarium={a} />
            </TouchableOpacity>
            <View style={styles.cardBottom}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{a.name}</Text>
                <Text style={styles.cardSubtitle}>
                  {a.fish.length} fish · {theme.name}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.openPill}
                onPress={() => openAquarium(a.id, 'remote')}
              >
                <Text style={styles.openText}>▷ Open</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.openPill} onPress={() => openAquarium(a.id, 'edit')}>
                <Text style={styles.openText}>⚙ Edit</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      {!selected && (
        <View style={styles.topbar}>
          <Image
            source={require('./assets/drawarium-header.png')}
            resizeMode="contain"
            style={styles.logo}
          />
          {session?.user && (
            <TouchableOpacity style={styles.avatar} onPress={() => selectTab('Profile')}>
              <Text style={styles.avatarText}>{session.user.name?.[0]?.toUpperCase() || 'F'}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {loading ? (
        <ActivityIndicator style={{ marginTop: 50 }} color="#70caff" />
      ) : !session?.user ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.authCard}>
            <Text style={styles.heading}>
              {mode === 'sign-in' ? 'Welcome to Drawarium' : 'Create an account'}
            </Text>
            {mode === 'sign-up' && (
              <TextInput
                style={styles.field}
                placeholder="Name"
                placeholderTextColor={COLORS.muted}
                value={name}
                onChangeText={setName}
              />
            )}
            <TextInput
              style={styles.field}
              placeholder="Email"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.field}
              placeholder="Password"
              placeholderTextColor={COLORS.muted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <TouchableOpacity disabled={busy} style={styles.primary} onPress={submitAuth}>
              <Text style={styles.primaryText}>
                {busy ? 'Please wait...' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
              <Text style={styles.subtitle}>
                {mode === 'sign-in'
                  ? 'New here? Create an account'
                  : 'Already have an account? Sign in'}
              </Text>
            </TouchableOpacity>
          </View>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
      ) : selected ? (
        screen === 'settings' ? (
          <AquariumSettings
            aquarium={selected}
            onClose={() => setScreen('remote')}
            onUpdated={(updated) => {
              setSelected(updated);
              void refresh();
            }}
            onTV={() => {
              setSelected(null);
              setTab('TV');
            }}
          />
        ) : screen === 'remote' ? (
          <RemoteScreen
            aquarium={selected}
            onBack={closeAquarium}
            onEdit={() => setScreen('edit')}
            onSettings={() => setScreen('settings')}
            onAddFish={() => {
              setFishAquarium(selected.id);
              setSelected(null);
              setTab('Create Fish');
            }}
          />
        ) : (
          <AquariumControls
            initial={selected}
            onBack={closeAquarium}
            onOpen={() => setScreen('remote')}
            onAddFish={() => {
              setFishAquarium(selected.id);
              setSelected(null);
              setTab('Create Fish');
            }}
            onUpdated={() => {
              void refresh();
              void getAquarium(selected.id)
                .then(setSelected)
                .catch(() => {});
            }}
          />
        )
      ) : tab === 'Aquariums' ? (
        aquariumList
      ) : tab === 'Create Fish' ? (
        drawAquarium ? (
          <DrawFishScreen
            aquariumId={drawAquarium}
            aquariumName={aquariums.find((a) => a.id === drawAquarium)?.name || 'Aquarium'}
            onBack={() => setDrawAquarium(null)}
            onSaved={() => {
              const id = drawAquarium;
              setDrawAquarium(null);
              setFishAquarium(null);
              setTab('Aquariums');
              void refresh();
              void openAquarium(id, 'remote');
            }}
          />
        ) : scanAquarium ? (
          <ScanFishScreen
            aquariumId={scanAquarium}
            aquariumName={aquariums.find((a) => a.id === scanAquarium)?.name || 'Aquarium'}
            onBack={() => setScanAquarium(null)}
            onSaved={() => {
              const id = scanAquarium;
              setScanAquarium(null);
              setFishAquarium(null);
              setTab('Aquariums');
              void refresh();
              void openAquarium(id, 'remote');
            }}
          />
        ) : (
          <CreateFishScreen
            key={fishAquarium || 'default'}
            aquariums={aquariums}
            initialId={fishAquarium}
            onCreateAquarium={addAquarium}
            onScan={setScanAquarium}
            onDraw={setDrawAquarium}
          />
        )
      ) : tab === 'TV' ? (
        <TvScreen />
      ) : (
        <ProfileScreen session={session} aquariums={aquariums} onSignOut={logout} />
      )}
      {!!session?.user && (
        <CreateAquariumModal
          visible={createVisible}
          busy={busy}
          onClose={() => setCreateVisible(false)}
          onCreate={submitNewAquarium}
        />
      )}
      {!!session?.user && !selected && (
        <View style={styles.bottomNav}>
          {NAV.map(({ label, icon }) => (
            <TouchableOpacity
              key={label}
              style={[styles.navItem, tab === label && styles.navActive]}
              onPress={() => selectTab(label)}
            >
              <Text style={[styles.navIcon, tab === label && styles.activeText]}>{icon}</Text>
              <Text style={[styles.navLabel, tab === label && styles.activeText]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topbar: {
    height: 78,
    backgroundColor: COLORS.bg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  logo: { width: 148, height: 52 },
  avatar: {
    backgroundColor: '#12658e',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: 'white', fontWeight: '800', fontSize: 18 },
  content: { padding: 16, paddingTop: 24, paddingBottom: 40 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  heading: { color: COLORS.white, fontSize: 27, fontWeight: '800' },
  subtitle: { color: COLORS.muted, fontSize: 14, marginTop: 5 },
  plusButton: {
    backgroundColor: '#195979',
    borderWidth: 1,
    borderColor: '#3a95b9',
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { fontSize: 32, color: 'white' },
  card: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 9,
    marginBottom: 17,
  },
  preview: {
    height: 174,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightRay: {
    position: 'absolute',
    left: '20%',
    top: -20,
    width: 65,
    height: 230,
    backgroundColor: '#ffffff14',
    transform: [{ rotate: '24deg' }],
  },
  previewFish: { fontSize: 23, textAlign: 'center', zIndex: 1 },
  scenery: { position: 'absolute', bottom: 14, fontSize: 24 },
  sand: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 13,
    backgroundColor: '#e4c59a99',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 8,
    paddingVertical: 13,
  },
  cardTitle: { color: COLORS.white, fontWeight: '800', fontSize: 17 },
  cardSubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  openPill: {
    backgroundColor: '#173b56',
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 11,
  },
  openText: { color: COLORS.white, fontSize: 13, fontWeight: '600' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 6,
  },
  navItem: { flex: 1, alignItems: 'center', borderRadius: 12, paddingVertical: 7 },
  navActive: { backgroundColor: '#0c4466' },
  navIcon: { fontSize: 25, color: COLORS.muted },
  navLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '700', marginTop: 3 },
  activeText: { color: '#78d9f5' },
  authCard: { backgroundColor: COLORS.panel, padding: 20, borderRadius: 17 },
  field: {
    backgroundColor: '#05253d',
    color: 'white',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 13,
    marginTop: 13,
  },
  primary: {
    backgroundColor: '#168fe1',
    padding: 14,
    borderRadius: 11,
    alignItems: 'center',
    marginTop: 18,
  },
  primaryText: { color: 'white', fontWeight: '800' },
  error: { color: '#ffb4b4', marginTop: 15 },
});
