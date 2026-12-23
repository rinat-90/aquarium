import React, { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  API_URL,
  getSessionCookie,
  getFishTextureDataUri,
  getAquarium,
  listAquariums,
  updateFish,
  releaseFish,
  type Fish,
  type Aquarium,
  type Session,
} from './api';
import { AquariumCanvas } from './LiveAquariumPreview';
import ScanFishScreen from './ScanFishScreen';

const C = {
  bg: '#052d4b',
  deep: '#05253d',
  panel: '#0d2e45',
  border: '#245675',
  muted: '#a8c4d5',
  white: '#f1f8ff',
  blue: '#168fe1',
};
function Tile({
  icon,
  title,
  subtitle,
  onPress,
  wide = false,
}: {
  icon: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  wide?: boolean;
}) {
  return (
    <TouchableOpacity onPress={onPress} style={[s.tile, wide && s.wide]}>
      <Text style={s.tileIcon}>{icon}</Text>
      <Text style={s.tileTitle}>{title}</Text>
      <Text style={s.muted}>{subtitle}</Text>
    </TouchableOpacity>
  );
}
function Soon(label: string) {
  Alert.alert(
    label,
    'This feature is coming to the Expo app. Your existing web functionality is unchanged.',
  );
}
function FishProfile({
  fish,
  aquarium,
  image,
  onBack,
  onClose,
  onUpdated,
  onRemoved,
}: {
  fish: Fish;
  aquarium: Aquarium;
  image?: string;
  onBack: () => void;
  onClose: () => void;
  onUpdated: (fish: Fish) => void;
  onRemoved: (id: string) => void;
}) {
  const [name, setName] = useState(fish.name);
  const [destinations, setDestinations] = useState<Aquarium[]>([]);
  const [destination, setDestination] = useState('');
  const [picker, setPicker] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setName(fish.name);
    setDestination('');
    setConfirmRelease(false);
  }, [fish.id, fish.name]);
  useEffect(() => {
    let active = true;
    void listAquariums()
      .then((items) => {
        if (active) setDestinations(items.filter((a) => a.id !== aquarium.id));
      })
      .catch((e) => console.warn('[Drawarium] Aquarium choices unavailable', e));
    return () => {
      active = false;
    };
  }, [aquarium.id]);
  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert('Unable to update fish', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.myFishRoot}>
      <View style={s.profileHeader}>
        <TouchableOpacity onPress={onBack} style={s.myFishClose}>
          <Text style={s.myFishCloseText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.myFishTitle}>Fish Profile</Text>
          <Text style={s.myFishMuted}>Meet your little swimmer</Text>
        </View>
        <TouchableOpacity onPress={onClose} style={s.myFishClose}>
          <Text style={s.myFishCloseText}>✕</Text>
        </TouchableOpacity>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.profileBody}>
        <View style={s.profileHero}>
          <View style={s.profileArt}>
            {image ? (
              <Image source={{ uri: image }} style={s.profileImage} resizeMode="contain" />
            ) : (
              <Text style={{ fontSize: 84 }}>🐠</Text>
            )}
          </View>
          <Text style={s.profileFishName}>{fish.name}</Text>
          <Text style={s.myFishMuted}>
            {fish.species === 'drawn' ? 'Hand-drawn Fish' : fish.species}
          </Text>
          {fish.createdAt && (
            <Text style={s.myFishMuted}>
              Created {new Date(fish.createdAt).toLocaleDateString()}
            </Text>
          )}
        </View>
        <View style={s.profileInfoRow}>
          <View style={s.profileInfo}>
            <Text style={s.myFishMuted}>Aquarium</Text>
            <Text style={s.myFishName}>{aquarium.name}</Text>
          </View>
          <View style={s.profileInfo}>
            <Text style={s.myFishMuted}>Appearance</Text>
            <Text style={s.myFishName}>
              {fish.species === 'drawn' ? 'Hand-drawn Fish' : fish.species}
            </Text>
          </View>
        </View>
        <View style={s.profileSection}>
          <Text style={s.profileSectionTitle}>Rename Fish</Text>
          <Text style={s.myFishMuted}>Give your little swimmer a new name.</Text>
          <Text style={s.profileLabel}>Fish name</Text>
          <TextInput
            style={s.profileInput}
            value={name}
            onChangeText={setName}
            maxLength={100}
            autoCapitalize="words"
            placeholder="Fish name"
            placeholderTextColor="#789bb2"
          />
          <TouchableOpacity
            disabled={busy || !name.trim() || name.trim() === fish.name}
            style={[
              s.profilePrimary,
              (busy || !name.trim() || name.trim() === fish.name) && s.profileDisabled,
            ]}
            onPress={() =>
              void act(async () => {
                const updated = await updateFish(fish.id, { name: name.trim() });
                onUpdated(updated);
              })
            }
          >
            <Text style={s.profileButtonText}>Save Name</Text>
          </TouchableOpacity>
        </View>
        <View style={s.profileSection}>
          <Text style={s.profileSectionTitle}>Move to Another Aquarium</Text>
          <Text style={s.myFishMuted}>Choose a new home for this fish.</Text>
          <TouchableOpacity
            disabled={busy}
            onPress={() => setPicker((v) => !v)}
            style={s.profilePicker}
          >
            <Text style={s.myFishName} numberOfLines={1}>
              🌊 {destinations.find((a) => a.id === destination)?.name ?? 'Choose an aquarium'}
            </Text>
            <Text style={s.myFishName}>{picker ? '⌃' : '⌄'}</Text>
          </TouchableOpacity>
          {picker && (
            <View style={s.profileChoices}>
              {destinations.length === 0 && (
                <Text style={s.myFishMuted}>No other aquariums available.</Text>
              )}
              {destinations.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  style={s.profileChoice}
                  onPress={() => {
                    setDestination(a.id);
                    setPicker(false);
                  }}
                >
                  <Text style={s.myFishName}>{a.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <TouchableOpacity
            disabled={busy || !destination}
            style={[s.profilePrimary, (busy || !destination) && s.profileDisabled]}
            onPress={() =>
              void act(async () => {
                await updateFish(fish.id, { aquariumId: destination });
                onRemoved(fish.id);
              })
            }
          >
            <Text style={s.profileButtonText}>Move Fish →</Text>
          </TouchableOpacity>
        </View>
        <View style={s.profileSection}>
          <Text style={s.profileSectionTitle}>Release Fish</Text>
          <Text style={s.myFishMuted}>Remove this fish from your aquarium.</Text>
          {confirmRelease ? (
            <View style={s.profileDanger}>
              <Text style={s.profileWarning}>Are you sure you want to release {fish.name}?</Text>
              <View style={s.profileActions}>
                <TouchableOpacity onPress={() => setConfirmRelease(false)} style={s.profileCancel}>
                  <Text style={s.myFishName}>Keep Fish</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() =>
                    void act(async () => {
                      await releaseFish(fish.id);
                      onRemoved(fish.id);
                    })
                  }
                  style={s.profileRelease}
                >
                  <Text style={s.profileReleaseText}>Release</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity onPress={() => setConfirmRelease(true)} style={s.profileRelease}>
              <Text style={s.profileReleaseText}>🌊 Release Fish</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
function MyFishScreen({
  aquarium,
  onClose,
  onViewAquarium,
  onAddFish,
}: {
  aquarium: Aquarium;
  onClose: () => void;
  onViewAquarium: () => void;
  onAddFish: () => void;
}) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [fishList, setFishList] = useState<Fish[]>(aquarium.fish ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    setFishList(aquarium.fish ?? []);
  }, [aquarium.id, aquarium.fish]);
  useEffect(() => {
    let active = true;
    const drawn = fishList.filter((f) => f.species === 'drawn' || !!f.paintKey);
    void Promise.all(
      drawn.map(async (f) => {
        if (images[f.id]) return;
        try {
          const uri = await getFishTextureDataUri(f.id);
          if (active) setImages((prev) => ({ ...prev, [f.id]: uri }));
        } catch (error) {
          console.warn('[Drawarium] Fish thumbnail unavailable', f.id, error);
        }
      }),
    );
    return () => {
      active = false;
    };
  }, [aquarium.id, fishList]);
  const selected = fishList.find((f) => f.id === selectedId);
  if (selected)
    return (
      <FishProfile
        fish={selected}
        aquarium={aquarium}
        image={images[selected.id]}
        onBack={() => setSelectedId(null)}
        onClose={onClose}
        onUpdated={(updated) => {
          setFishList((prev) => prev.map((f) => (f.id === selected.id ? { ...f, ...updated } : f)));
        }}
        onRemoved={(id) => {
          setFishList((prev) => prev.filter((f) => f.id !== id));
          setSelectedId(null);
        }}
      />
    );
  return (
    <View style={s.myFishRoot}>
      <View style={s.myFishHeader}>
        <View style={{ flex: 1 }}>
          <Text style={s.myFishTitle}>My Fish</Text>
          <Text style={s.myFishMuted}>{fishList.length} fish in this aquarium</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close My Fish"
          onPress={onClose}
          style={s.myFishClose}
        >
          <Text style={s.myFishCloseText}>✕</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.myFishBody}>
        {fishList.length === 0 && (
          <Text style={s.myFishMuted}>No fish yet. Add your first fish!</Text>
        )}
        {fishList.map((f) => (
          <TouchableOpacity
            key={f.id}
            accessibilityRole="button"
            onPress={() => setSelectedId(f.id)}
            style={s.myFishCard}
          >
            <View style={s.myFishThumb}>
              {images[f.id] ? (
                <Image source={{ uri: images[f.id] }} style={s.myFishImage} resizeMode="contain" />
              ) : (
                <Text style={{ fontSize: 35 }}>{f.species === 'drawn' ? '🎨' : '🐠'}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.myFishName}>{f.name}</Text>
              <Text style={s.myFishMuted}>
                {f.species === 'drawn' ? 'Hand-Drawn Fish' : f.species}
              </Text>
            </View>
            <Text style={s.myFishArrow}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={s.myFishFooter}>
        <TouchableOpacity accessibilityRole="button" onPress={onViewAquarium} style={s.myFishView}>
          <Text style={s.myFishViewIcon}>▣</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.myFishName}>View Aquarium</Text>
            <Text style={s.myFishMuted}>Open your swimming aquarium</Text>
          </View>
          <Text style={s.myFishArrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onAddFish} style={s.myFishAdd}>
          <Text style={s.myFishAddText}>＋ Add Fish</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
export function RemoteScreen({
  aquarium,
  onBack,
  onEdit,
  onSettings,
  onAddFish,
}: {
  aquarium: Aquarium;
  onBack: () => void;
  onEdit: () => void;
  onSettings: () => void;
  onAddFish: () => void;
}) {
  const [fishOpen, setFishOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [feedPending, setFeedPending] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [feedCooldownUntil, setFeedCooldownUntil] = useState(0);
  const [feedRemaining, setFeedRemaining] = useState(0);
  const [feedSequence, setFeedSequence] = useState(0);
  const feedSocket = useRef<Socket | null>(null);
  useEffect(() => {
    const socket = io(API_URL, {
      autoConnect: true,
      transports: ['websocket'],
      reconnection: true,
      extraHeaders: {
        ...(getSessionCookie() ? { Cookie: getSessionCookie()! } : {}),
        Origin: process.env.EXPO_PUBLIC_WEB_URL || 'https://aquariumweb-production.up.railway.app',
      },
    });
    feedSocket.current = socket;
    socket.on('connect', () => {
      socket
        .timeout(5000)
        .emit('aquarium:join', aquarium.id, (err: Error | null, result?: { ok: boolean }) => {});
    });
    return () => {
      feedSocket.current = null;
      socket.disconnect();
    };
  }, [aquarium.id]);
  useEffect(() => {
    if (!feedCooldownUntil) return;
    const tick = () =>
      setFeedRemaining(Math.max(0, Math.ceil((feedCooldownUntil - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [feedCooldownUntil]);
  const feedFish = () => {
    if (feedPending || Date.now() < feedCooldownUntil) return;
    if (!(remoteAquarium.fish?.length ?? 0)) {
      Alert.alert('No fish yet', 'Add a fish before feeding.');
      return;
    }
    const socket = feedSocket.current;
    if (!socket?.connected) {
      setFeedError('Aquarium is offline. Check your connection and try again.');
      return;
    }
    setFeedPending(true);
    setFeedError('');
    socket
      .timeout(5000)
      .emit(
        'aquarium:feed',
        aquarium.id,
        (err: Error | null, result?: { ok: boolean; retryAfterMs?: number }) => {
          setFeedPending(false);
          if (err || !result) {
            setFeedError('Could not reach the aquarium. Please try again.');
            return;
          }
          if (result.ok) {
            setFeedCooldownUntil(Date.now() + 3000);
            setFeedSequence((n) => n + 1);
            setLiveOpen(true);
            setFishOpen(true);
            return;
          }
          if (result.retryAfterMs) setFeedCooldownUntil(Date.now() + result.retryAfterMs);
          setFeedError('Feeding is temporarily unavailable. Please try again shortly.');
        },
      );
  };

  const [remoteAquarium, setRemoteAquarium] = useState(aquarium);
  useEffect(() => {
    setRemoteAquarium(aquarium);
  }, [aquarium]);
  const onScanSaved = () => {
    setScanOpen(false);
    void getAquarium(aquarium.id)
      .then(setRemoteAquarium)
      .catch((error) => console.warn('[Drawarium] Refresh after scan failed', error));
  };
  return (
    <View style={s.remoteRoot}>
      <View style={s.remoteHeader}>
        <TouchableOpacity onPress={onBack} style={s.iconButton}>
          <Text style={s.headerIcon}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.remoteTitle} numberOfLines={1}>
            {aquarium.name}
          </Text>
          <Text style={s.muted}>🐠 Aquarium Remote</Text>
        </View>
        <TouchableOpacity onPress={onSettings} style={s.iconButton}>
          <Text style={s.headerIcon}>⚙</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.remoteBody}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open My Fish"
          onPress={() => setFishOpen(true)}
          style={s.hero}
        >
          <Text style={{ fontSize: 32 }}>🐠</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.heroTitle}>Your fish are swimming!</Text>
            <Text style={s.muted}>{remoteAquarium.fish.length} fish in your aquarium</Text>
          </View>
          <Text style={s.chevron}>›</Text>
        </TouchableOpacity>
        <View style={s.tileRow}>
          <Tile
            icon="🍽️"
            title={
              feedPending ? 'Feeding…' : feedRemaining > 0 ? `Wait ${feedRemaining}s` : 'Feed Fish'
            }
            subtitle="Drop some food"
            onPress={feedFish}
          />
          <Tile icon="🐟" title="Add Fish" subtitle="Create a new friend" onPress={onAddFish} />
        </View>
        {!!feedError && <Text style={{ color: '#ffb9c3', paddingVertical: 8 }}>{feedError}</Text>}
        <Tile
          icon="📸"
          title="Scan Drawing"
          subtitle="Bring your drawing to life"
          onPress={() => setScanOpen(true)}
          wide
        />
        <Tile
          icon="🎨"
          title="Decorate Aquarium"
          subtitle="Make your own underwater world"
          onPress={onEdit}
          wide
        />
      </ScrollView>
      <Modal
        visible={fishOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setFishOpen(false)}
      >
        {liveOpen ? (
          <View style={s.liveRoot}>
            <View style={s.liveHeader}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setLiveOpen(false)}
                style={s.myFishClose}
              >
                <Text style={s.myFishCloseText}>←</Text>
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={s.myFishName}>{aquarium.name}</Text>
                <Text style={s.myFishMuted}>
                  Live Aquarium · {remoteAquarium.fish.length} fish swimming
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setLiveOpen(false);
                  setFishOpen(false);
                }}
                style={s.myFishClose}
              >
                <Text style={s.myFishCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <AquariumCanvas aquarium={remoteAquarium} feedSequence={feedSequence} fullscreen />
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={feedPending || feedRemaining > 0}
              onPress={feedFish}
              style={{
                backgroundColor: '#168fe1',
                margin: 16,
                padding: 15,
                borderRadius: 12,
                alignItems: 'center',
                opacity: feedPending || feedRemaining > 0 ? 0.6 : 1,
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>
                {feedPending
                  ? 'Feeding…'
                  : feedRemaining > 0
                    ? `Feed again in ${feedRemaining}s`
                    : '🍽️ Feed Again'}
              </Text>
            </TouchableOpacity>
            {!!feedError && (
              <Text style={{ color: '#ffb9c3', marginHorizontal: 16, marginBottom: 12 }}>
                {feedError}
              </Text>
            )}
          </View>
        ) : (
          <MyFishScreen
            aquarium={remoteAquarium}
            onClose={() => setFishOpen(false)}
            onViewAquarium={() => setLiveOpen(true)}
            onAddFish={() => {
              setFishOpen(false);
              onAddFish();
            }}
          />
        )}
      </Modal>
      <Modal
        visible={scanOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScanOpen(false)}
      >
        <ScanFishScreen
          aquariumId={aquarium.id}
          aquariumName={aquarium.name}
          onBack={() => setScanOpen(false)}
          onSaved={onScanSaved}
        />
      </Modal>
    </View>
  );
}
// FINNY_AQUARIUM_SELECTOR_V1
export function CreateFishScreen({
  aquariums,
  initialId,
  onCreateAquarium,
  onScan,
  onDraw,
}: {
  aquariums: Aquarium[];
  initialId?: string | null;
  onCreateAquarium?: () => void;
  onScan?: (id: string) => void;
  onDraw?: (id: string) => void;
}) {
  const [chosen, setChosen] = useState<string>('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const validInitial = initialId && aquariums.some((a) => a.id === initialId) ? initialId : null;
  const fallback = aquariums.find((a) => a.isDefault)?.id ?? aquariums[0]?.id ?? '';
  const selectedId =
    chosen && aquariums.some((a) => a.id === chosen) ? chosen : (validInitial ?? fallback);
  const selectedAquarium = aquariums.find((a) => a.id === selectedId);
  React.useEffect(() => {
    setChosen(validInitial ?? fallback);
    setPickerOpen(false);
  }, [initialId, validInitial, fallback]);
  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.selectBox}>
        <Text style={s.sectionTitle}>Destination Aquarium</Text>
        <Text style={[s.muted, { marginTop: 5 }]}>Your new fish will join this aquarium.</Text>
        {selectedAquarium ? (
          <>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Choose destination aquarium"
              onPress={() => aquariums.length > 1 && setPickerOpen((v) => !v)}
              style={[
                s.choice,
                {
                  marginTop: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 16,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[s.choiceText, { fontWeight: '800', fontSize: 16 }]}>
                  🌊 {selectedAquarium.name}
                </Text>
                <Text style={s.muted}>
                  {selectedAquarium.isDefault ? 'Default aquarium · ' : ''}
                  {selectedAquarium.fish?.length ?? 0} fish
                </Text>
              </View>
              {aquariums.length > 1 && <Text style={s.choiceText}>{pickerOpen ? '⌃' : '⌄'}</Text>}
            </TouchableOpacity>
            {pickerOpen && aquariums.length > 1 && (
              <View style={{ marginTop: 8, gap: 7 }}>
                {aquariums.map((a) => (
                  <TouchableOpacity
                    accessibilityRole="button"
                    key={a.id}
                    onPress={() => {
                      setChosen(a.id);
                      setPickerOpen(false);
                    }}
                    style={[
                      s.choice,
                      selectedId === a.id && s.choiceActive,
                      {
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.choiceText}>{a.name}</Text>
                      <Text style={s.muted}>
                        {a.isDefault ? 'Default · ' : ''}
                        {a.fish?.length ?? 0} fish
                      </Text>
                    </View>
                    {selectedId === a.id && <Text style={s.choiceText}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            <Text style={[s.muted, { marginTop: 12 }]}>Create an aquarium before adding fish.</Text>
            {onCreateAquarium && (
              <TouchableOpacity style={s.actionButton} onPress={onCreateAquarium}>
                <Text style={s.actionText}>＋ Create Aquarium</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
      {[
        [
          '🎨',
          'Draw Your Fish',
          'Draw your own fish, give it a name, and watch it swim in your aquarium.',
          'Start Drawing',
        ],
        [
          '📸',
          'Scan Your Drawing',
          'Draw a fish on paper, scan it with your camera, and bring it to life.',
          'Scan Drawing',
        ],
        [
          '🐠',
          'Customize 3D Fish',
          'Choose a fish, change its colors and appearance, and make it your own.',
          'Customize Fish',
        ],
      ].map(([icon, title, description, action]) => (
        <View key={title} style={s.createCard}>
          <View style={s.createArt}>
            <Text style={{ fontSize: 45 }}>{icon}</Text>
          </View>
          <View style={{ flex: 1, padding: 14 }}>
            <Text style={s.sectionTitle}>{title}</Text>
            <Text style={s.muted}>{description}</Text>
            <TouchableOpacity
              style={[s.actionButton, !selectedAquarium && { opacity: 0.5 }]}
              disabled={!selectedAquarium}
              onPress={() =>
                title === 'Scan Your Drawing' && onScan
                  ? onScan(selectedId)
                  : title === 'Draw Your Fish' && onDraw
                    ? onDraw(selectedId)
                    : Soon(title)
              }
            >
              <Text style={s.actionText}>{action} →</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
export { TvScreen } from './TvBroadcastScreen';
export function ProfileScreen({
  session,
  aquariums,
  onSignOut,
}: {
  session: Session;
  aquariums: Aquarium[];
  onSignOut: () => void;
}) {
  const user = session?.user;
  const [name, setName] = useState(user?.name || '');
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={s.pageTitle}>My Profile</Text>
      <Text style={s.muted}>Manage your account and aquarium collection.</Text>
      <View style={s.profileCard}>
        <View style={s.profileAvatar}>
          <Text style={s.avatarLetter}>{user?.name?.[0]?.toUpperCase() || 'F'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.sectionTitle}>{user?.name}</Text>
          <Text style={s.muted}>{user?.email}</Text>
        </View>
      </View>
      <View style={s.profileCardColumn}>
        <Text style={s.sectionTitle}>Account Information</Text>
        <Text style={s.muted}>Update how your name appears in Finny.</Text>
        <Text style={s.fieldLabel}>Display Name</Text>
        <TextInput
          style={s.input}
          value={name}
          onChangeText={setName}
          placeholderTextColor={C.muted}
        />
        <Text style={s.fieldLabel}>Email Address</Text>
        <View style={s.input}>
          <Text style={s.muted}>{user?.email}</Text>
        </View>
        <Text style={[s.muted, { marginTop: 16 }]}>
          Account changes will be connected to the existing API next.
        </Text>
        <TouchableOpacity disabled style={[s.actionButton, { opacity: 0.45, marginTop: 20 }]}>
          <Text style={s.actionText}>Save Changes</Text>
        </TouchableOpacity>
      </View>
      <View style={s.profileCardColumn}>
        <Text style={s.sectionTitle}>Your Collection</Text>
        <Text style={s.muted}>
          {aquariums.length} aquariums · {aquariums.reduce((n, a) => n + a.fish.length, 0)} fish
        </Text>
        <TouchableOpacity onPress={onSignOut} style={[s.actionButton, { marginTop: 22 }]}>
          <Text style={s.actionText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderColor: '#18394e',
  },
  profileBody: { padding: 20, paddingBottom: 55, gap: 18 },
  profileHero: {
    backgroundColor: '#123b56',
    borderWidth: 1,
    borderColor: '#285a77',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    gap: 9,
  },
  profileArt: {
    width: '100%',
    height: 210,
    backgroundColor: '#1168a2',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileImage: { width: '100%', height: '100%' },
  profileFishName: { fontSize: 26, fontWeight: '800', color: '#fff', marginTop: 12 },
  profileInfoRow: { flexDirection: 'row', gap: 12 },
  profileInfo: { flex: 1, backgroundColor: '#123b56', borderRadius: 14, padding: 16, gap: 7 },
  profileSection: {
    backgroundColor: '#0d3048',
    borderWidth: 1,
    borderColor: '#285a77',
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  profileSectionTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  profileLabel: { color: '#98bbd1', fontSize: 14, marginTop: 8 },
  profileInput: {
    color: '#fff',
    backgroundColor: '#061f32',
    borderWidth: 1,
    borderColor: '#32617d',
    borderRadius: 12,
    padding: 14,
    fontSize: 17,
  },
  profilePrimary: {
    backgroundColor: '#168fe1',
    padding: 16,
    borderRadius: 13,
    alignItems: 'center',
  },
  profileDisabled: { opacity: 0.4 },
  profileButtonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  profilePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0a3558',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#5687aa',
  },
  profileChoices: { backgroundColor: '#0a3558', borderRadius: 12, padding: 8 },
  profileChoice: { padding: 13, borderBottomWidth: 1, borderColor: '#285a77' },
  profileRelease: {
    borderWidth: 1,
    borderColor: '#d74b71',
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
    flex: 1,
    backgroundColor: '#293047',
  },
  profileReleaseText: { color: '#ff9eb5', fontSize: 17, fontWeight: '800' },
  profileDanger: {
    backgroundColor: '#293047',
    borderWidth: 1,
    borderColor: '#d74b71',
    borderRadius: 12,
    padding: 14,
    gap: 15,
  },
  profileWarning: { color: '#ffb5c6', fontSize: 15 },
  profileActions: { flexDirection: 'row', gap: 10 },
  profileCancel: {
    flex: 1,
    backgroundColor: '#18435d',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  liveRoot: { flex: 1, backgroundColor: '#00162c' },
  liveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 14,
    backgroundColor: '#082b42',
  },
  myFishRoot: { flex: 1, backgroundColor: '#061f32' },
  myFishHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderColor: '#18394e',
  },
  myFishTitle: { color: '#f1f8ff', fontSize: 31, fontWeight: '800' },
  myFishMuted: { color: '#98bbd1', fontSize: 14, marginTop: 5 },
  myFishClose: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#32617d',
    backgroundColor: '#12384f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  myFishCloseText: { color: '#fff', fontSize: 25 },
  myFishBody: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30 },
  myFishCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#0d3048',
    borderWidth: 1,
    borderColor: '#285a77',
    borderRadius: 17,
    padding: 14,
    marginBottom: 12,
  },
  myFishThumb: {
    width: 65,
    height: 65,
    borderRadius: 13,
    backgroundColor: '#12669a',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  myFishImage: { width: '100%', height: '100%' },
  myFishName: { color: '#f1f8ff', fontSize: 18, fontWeight: '800' },
  myFishArrow: { color: '#91bcd6', fontSize: 28 },
  myFishDetails: { width: '100%', paddingTop: 10, borderTopWidth: 1, borderColor: '#285a77' },
  myFishFooter: { padding: 20, borderTopWidth: 1, borderColor: '#18394e', gap: 15 },
  myFishView: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#123950',
    borderWidth: 1,
    borderColor: '#32617d',
    borderRadius: 16,
    padding: 18,
  },
  myFishViewIcon: { color: '#fff', fontSize: 25 },
  myFishAdd: { backgroundColor: '#168fe1', borderRadius: 14, padding: 17, alignItems: 'center' },
  myFishAddText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 22 },
  page: { padding: 16, paddingBottom: 70 },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '800', marginBottom: 8 },
  sectionTitle: { color: C.white, fontSize: 19, fontWeight: '800' },
  remoteRoot: { flex: 1, backgroundColor: '#075179' },
  remoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: '#05283e',
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  iconButton: {
    width: 46,
    height: 46,
    backgroundColor: C.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcon: { color: C.white, fontSize: 27 },
  remoteTitle: { color: C.white, fontSize: 23, fontWeight: '800' },
  remoteBody: { padding: 16, paddingBottom: 100, minHeight: 700 },
  hero: {
    backgroundColor: '#0b2e46',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 23,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  heroTitle: { color: C.white, fontSize: 17, fontWeight: '800', marginBottom: 4 },
  chevron: { color: C.muted, fontSize: 30 },
  tileRow: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    backgroundColor: '#0d2d43',
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 21,
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 13,
    marginBottom: 13,
  },
  wide: { minHeight: 125, width: '100%' },
  tileIcon: { fontSize: 33, marginBottom: 13 },
  tileTitle: {
    color: C.white,
    fontWeight: '800',
    fontSize: 17,
    marginBottom: 4,
    textAlign: 'center',
  },
  fishPanel: { backgroundColor: C.panel, borderRadius: 15, padding: 12, marginBottom: 16 },
  fishLine: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  fishName: { color: C.white, fontWeight: '700' },
  selectBox: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
  },
  choice: {
    padding: 12,
    backgroundColor: '#133e59',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.border,
  },
  choiceActive: { backgroundColor: '#146a95', borderColor: '#72cfff' },
  choiceText: { color: C.white },
  createCard: {
    flexDirection: 'row',
    backgroundColor: '#092d47',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    overflow: 'hidden',
    marginBottom: 16,
    minHeight: 166,
  },
  createArt: {
    width: 104,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#12628a',
  },
  actionButton: {
    backgroundColor: C.blue,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 12,
  },
  actionText: { color: C.white, fontWeight: '800' },
  tvHeading: { flexDirection: 'row', gap: 14, alignItems: 'center', marginVertical: 24 },
  tvPanel: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    padding: 22,
  },
  instruction: { color: C.white, fontSize: 16, lineHeight: 28, marginTop: 10 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 18,
    marginTop: 24,
  },
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#27618b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: C.white, fontSize: 30, fontWeight: '800' },
  profileCardColumn: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 20,
    marginTop: 18,
  },
  fieldLabel: { color: C.white, fontWeight: '700', marginTop: 20, marginBottom: 8 },
  input: {
    backgroundColor: '#123b56',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    padding: 14,
    color: C.white,
    fontSize: 16,
  },
});
