import { LiveAquariumPreview } from './LiveAquariumPreview';
import { io, type Socket } from 'socket.io-client';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Aquarium,
  AquariumAppearance,
  DEFAULT_APPEARANCE,
  API_URL,
  getSessionCookie,
  getAquarium,
  renameAquarium,
  saveAquariumAppearance,
  setDefaultAquarium,
} from './api';

type Section = 'Overview' | 'Fish' | 'Appearance' | 'Decorations' | 'Feeding' | 'Settings';
const sections: { label: Section; icon: string }[] = [
  { label: 'Overview', icon: '▦' },
  { label: 'Fish', icon: '🐠' },
  { label: 'Appearance', icon: '🎨' },
  { label: 'Decorations', icon: '🪸' },
  { label: 'Feeding', icon: '◌' },
  { label: 'Settings', icon: '⚙' },
];
const themes = [
  {
    id: 'sunny-reef',
    label: 'Sunny Reef',
    emoji: '🪸',
    background: 'coral',
    substrate: 'white-sand',
    lighting: 'sunny',
    bubbles: 'lots',
  },
  {
    id: 'ocean-garden',
    label: 'Ocean Garden',
    emoji: '🌿',
    background: 'ocean',
    substrate: 'sand',
    lighting: 'soft',
    bubbles: 'some',
  },
  {
    id: 'midnight-sea',
    label: 'Midnight Sea',
    emoji: '🌙',
    background: 'deep-sea',
    substrate: 'dark-gravel',
    lighting: 'night',
    bubbles: 'some',
  },
  {
    id: 'magic-lagoon',
    label: 'Magic Lagoon',
    emoji: '✨',
    background: 'fantasy',
    substrate: 'pebbles',
    lighting: 'soft',
    bubbles: 'lots',
  },
] as const;
const options = {
  background: ['ocean', 'coral', 'deep-sea', 'fantasy'],
  substrate: ['sand', 'pebbles', 'dark-gravel', 'white-sand'],
  lighting: ['sunny', 'soft', 'night'],
  bubbles: ['none', 'some', 'lots'],
} as const;
const palette = {
  bg: '#052d4b',
  panel: '#0a2940',
  border: '#1a4765',
  muted: '#a9bfd2',
  blue: '#208fe4',
  white: '#f3f8ff',
};
export default function AquariumControls({
  initial,
  onBack,
  onOpen,
  onAddFish,
  onUpdated,
}: {
  initial: Aquarium;
  onBack: () => void;
  onOpen: () => void;
  onAddFish: () => void;
  onUpdated: () => void;
}) {
  const [aquarium, setAquarium] = useState<Aquarium>({ ...initial, fish: initial.fish ?? [] });
  const [section, setSection] = useState<Section>('Overview');
  const [appearance, setAppearance] = useState<AquariumAppearance>({
    ...DEFAULT_APPEARANCE,
    ...(initial.appearance ?? {}),
  });
  const [saved, setSaved] = useState<AquariumAppearance>({
    ...DEFAULT_APPEARANCE,
    ...(initial.appearance ?? {}),
  });
  const [name, setName] = useState(initial.name);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [feeding, setFeeding] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [feedCooldownUntil, setFeedCooldownUntil] = useState(0);
  const [feedRemaining, setFeedRemaining] = useState(0);
  const feedSocket = React.useRef<Socket | null>(null);
  useEffect(() => {
    const socket = io(API_URL, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      extraHeaders: getSessionCookie() ? { Cookie: getSessionCookie()! } : {},
    });
    feedSocket.current = socket;
    socket.on('connect', () => {
      socket
        .timeout(5000)
        .emit('aquarium:join', initial.id, (err: Error | null, result?: { ok: boolean }) => {
          if (err || !result?.ok) console.warn('[Finny] Aquarium socket join failed');
        });
    });
    return () => {
      feedSocket.current = null;
      socket.disconnect();
    };
  }, [initial.id]);
  useEffect(() => {
    if (!feedCooldownUntil) return;
    const tick = () =>
      setFeedRemaining(Math.max(0, Math.ceil((feedCooldownUntil - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [feedCooldownUntil]);
  const feedFish = () => {
    if (feeding || Date.now() < feedCooldownUntil || !(aquarium.fish?.length ?? 0)) return;
    const socket = feedSocket.current;
    if (!socket?.connected) {
      setFeedError('Aquarium is offline. Check the API connection and try again.');
      return;
    }
    setFeeding(true);
    setFeedError('');
    socket
      .timeout(5000)
      .emit(
        'aquarium:feed',
        aquarium.id,
        (err: Error | null, result?: { ok: boolean; retryAfterMs?: number }) => {
          setFeeding(false);
          if (err || !result) {
            setFeedError('Could not reach the aquarium. Please try again.');
            return;
          }
          if (result.ok) {
            setFeedCooldownUntil(Date.now() + 3000);
            setMessage('✓ Fish fed! Connected aquariums and TVs received the event.');
            return;
          }
          if (result.retryAfterMs) setFeedCooldownUntil(Date.now() + result.retryAfterMs);
          setFeedError('Feeding is temporarily unavailable. Please try again shortly.');
        },
      );
  };
  const [decorationCategory, setDecorationCategory] = useState<'all' | 'plants' | 'rocks'>('all');
  const [selectedDecorationId, setSelectedDecorationId] = useState<string | null>(null);
  const dirty = JSON.stringify(appearance) !== JSON.stringify(saved);
  useEffect(() => {
    let active = true;
    getAquarium(initial.id)
      .then((a) => {
        if (!active) return;
        setAquarium({ ...a, fish: a.fish ?? [] });
        setName(a.name);
        const next = { ...DEFAULT_APPEARANCE, ...(a.appearance ?? {}) };
        setAppearance(next);
        setSaved(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initial.id]);
  const change = (patch: Partial<AquariumAppearance>) => {
    setAppearance((prev) => ({ ...prev, ...patch }));
    setMessage('');
  };
  const save = async () => {
    setBusy(true);
    setMessage('');

    try {
      const expectedTheme = appearance.themeId;

      await saveAquariumAppearance(aquarium.id, appearance);

      // Read the aquarium again to verify the backend persisted our changes.
      const updated = await getAquarium(aquarium.id);
      const actualTheme = updated.appearance?.themeId;

      if (actualTheme !== expectedTheme) {
        throw new Error(
          `Theme was not persisted. Expected ${expectedTheme}, received ${actualTheme}`,
        );
      }

      setAquarium((prev) => ({
        ...prev,
        ...updated,
        fish: updated.fish ?? prev.fish ?? [],
      }));

      setSaved({
        ...DEFAULT_APPEARANCE,
        ...updated.appearance,
      });

      setMessage('✓ Aquarium appearance saved and verified');
      onUpdated();
    } catch (e) {
      Alert.alert(
        'Could not verify aquarium appearance',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      setBusy(false);
    }
  };
  const saveName = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const updated = await renameAquarium(aquarium.id, name.trim());
      setAquarium((prev) => ({ ...prev, ...updated, fish: updated.fish ?? prev.fish ?? [] }));
      setName(updated.name);
      setMessage('✓ Aquarium name saved');
      onUpdated();
    } catch (e) {
      Alert.alert('Could not rename aquarium', String(e));
    } finally {
      setBusy(false);
    }
  };
  const makeDefault = async () => {
    setBusy(true);
    try {
      await setDefaultAquarium(aquarium.id);
      setAquarium((prev) => ({ ...prev, isDefault: true }));
      setMessage('✓ Default aquarium updated');
      onUpdated();
    } catch (e) {
      Alert.alert('Could not update default aquarium', String(e));
    } finally {
      setBusy(false);
    }
  };
  const decorationCatalog = [
    {
      id: 'rocks',
      label: 'Rocks',
      emoji: '🪨',
      category: 'rocks',
      scale: 0.9,
      color: '#739fc8',
      maxScale: 1.8,
    },
    {
      id: 'seaweed',
      label: 'Seaweed',
      emoji: '🌿',
      category: 'plants',
      scale: 0.85,
      color: '#43ca78',
      maxScale: 1.6,
    },
    {
      id: 'coral',
      label: 'Coral',
      emoji: '🪸',
      category: 'plants',
      scale: 1,
      color: '#ff83a9',
      maxScale: 1.8,
    },
  ] as const;
  const decorationInstances = appearance.decorationInstances ?? [];
  const selectedDecoration = decorationInstances.find((d) => d.id === selectedDecorationId);
  const updateDecoration = (
    id: string,
    patch: Partial<AquariumAppearance['decorationInstances'][number]>,
  ) => {
    change({
      decorationInstances: decorationInstances.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    });
  };
  const addDecoration = (asset: (typeof decorationCatalog)[number]) => {
    if (decorationInstances.length >= 30) return;
    const id = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    change({
      decorationInstances: [
        ...decorationInstances,
        {
          id,
          assetId: asset.id,
          x: 0.5,
          depth: 0.5,
          scale: asset.scale,
          rotation: 0,
          color: asset.color,
        },
      ],
    });
    setSelectedDecorationId(id);
  };
  const adjust = (value: number, amount: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Number((value + amount).toFixed(3))));
  const stepper = (label: string, value: string, decrement: () => void, increment: () => void) => (
    <View style={s.decorationStepper}>
      <Text style={s.groupTitle}>{label}</Text>
      <View style={s.decorationStepperRow}>
        <TouchableOpacity
          accessibilityLabel={`Decrease ${label}`}
          onPress={decrement}
          style={s.decorationStepButton}
        >
          <Text style={s.decorationStepText}>−</Text>
        </TouchableOpacity>
        <Text style={s.decorationStepValue}>{value}</Text>
        <TouchableOpacity
          accessibilityLabel={`Increase ${label}`}
          onPress={increment}
          style={s.decorationStepButton}
        >
          <Text style={s.decorationStepText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
  const choiceCards = (
    title: string,
    subtitle: string,
    key: keyof Pick<AquariumAppearance, 'background' | 'substrate' | 'lighting' | 'bubbles'>,
    items: readonly {
      value: string;
      label: string;
      emoji: string;
      colors: readonly [string, string];
    }[],
  ) => (
    <View style={s.visualGroup} key={key}>
      <Text style={s.visualHeading}>{title}</Text>
      <Text style={s.visualSubtitle}>{subtitle}</Text>
      <View style={s.visualGrid}>
        {items.map((item) => {
          const selected = appearance[key] === item.value;
          return (
            <TouchableOpacity
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => change({ [key]: item.value, themeId: null })}
              style={[s.visualCard, selected && s.visualCardActive]}
            >
              <View
                style={[
                  s.visualArtwork,
                  { backgroundColor: item.colors[0], borderBottomColor: item.colors[1] },
                ]}
              >
                <Text style={s.visualEmoji}>{item.emoji}</Text>
                {selected && <Text style={s.visualCheck}>✓</Text>}
              </View>
              <Text style={s.visualLabel}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
  const backgroundCards = [
    { value: 'ocean', label: 'Ocean', emoji: '🌊', colors: ['#08659a', '#042847'] },
    { value: 'coral', label: 'Coral', emoji: '🪸', colors: ['#25b5c1', '#08738c'] },
    { value: 'deep-sea', label: 'Deep Sea', emoji: '🐙', colors: ['#1a326b', '#070e29'] },
    { value: 'fantasy', label: 'Fantasy', emoji: '✨', colors: ['#7954c4', '#20134b'] },
  ] as const;
  const substrateCards = [
    { value: 'sand', label: 'Sand', emoji: '🏖️', colors: ['#d8c28b', '#ae8b57'] },
    { value: 'white-sand', label: 'White Sand', emoji: '🤍', colors: ['#f6f1df', '#d6d2c7'] },
    { value: 'pebbles', label: 'Pebbles', emoji: '🪨', colors: ['#a9a99f', '#6a6b67'] },
    { value: 'dark-gravel', label: 'Dark Gravel', emoji: '🌑', colors: ['#4d5360', '#1e222a'] },
  ] as const;
  const lightingCards = [
    { value: 'sunny', label: 'Sunny', emoji: '☀️', colors: ['#2e708e', '#0b3b59'] },
    { value: 'soft', label: 'Soft', emoji: '🌤️', colors: ['#397c90', '#0a3c58'] },
    { value: 'night', label: 'Night', emoji: '🌙', colors: ['#214264', '#0a203c'] },
  ] as const;
  const bubbleCards = [
    { value: 'none', label: 'None', emoji: '🚫', colors: ['#2a6e82', '#12405c'] },
    { value: 'some', label: 'Some', emoji: '🫧', colors: ['#2a6e82', '#12405c'] },
    { value: 'lots', label: 'Lots', emoji: '🫧🫧', colors: ['#2a6e82', '#12405c'] },
  ] as const;
  return (
    <ScrollView contentContainerStyle={s.container}>
      <View style={s.editorHeader}>
        <View style={s.editorTitleRow}>
          <TouchableOpacity onPress={onBack} style={s.headerBack}>
            <Text style={s.headerButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={s.title} numberOfLines={1}>
            {aquarium.name}
          </Text>
          <View style={s.livePill}>
            <Text style={s.live}>● Preview</Text>
          </View>
        </View>
        <View style={s.headerActions}>
          <TouchableOpacity onPress={onOpen} style={s.headerOutline}>
            <Text style={s.headerButtonText}>↗ Open Aquarium</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSection('Appearance')} style={s.headerPrimary}>
            <Text style={s.headerButtonText}>⚙ Customize</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.tabScroll}
        contentContainerStyle={s.tabs}
      >
        {sections.map((item) => (
          <TouchableOpacity
            key={item.label}
            onPress={() => {
              setSection(item.label);
              setMessage('');
            }}
            style={[s.tab, section === item.label && s.tabActive]}
          >
            <Text style={s.tabText}>
              {item.icon} {item.label}
              {item.label === 'Fish' ? ` (${aquarium.fish?.length ?? 0})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <LiveAquariumPreview aquarium={aquarium} appearance={appearance} />
      <Text style={s.previewNote}>Live Three.js preview · Saved 3D, painted, and drawn fish</Text>
      {section === 'Overview' &&
        (aquarium.fish?.length ?? 0) === 0 &&
        appearance.themeId === null && (
          <View style={s.emptyGuide}>
            <Text style={s.emptyTitle}>Your underwater world is ready!</Text>
            <Text style={s.emptyCopy}>
              Start with a blank canvas: add your first fish or choose a theme below.
            </Text>
            <TouchableOpacity onPress={onAddFish} style={s.addFishButton}>
              <Text style={s.headerButtonText}>＋ Add Your First Fish</Text>
            </TouchableOpacity>
          </View>
        )}
      {(section === 'Overview' || section === 'Appearance') && (
        <View style={section === 'Overview' ? s.themeSection : s.panel}>
          {section === 'Appearance' && <Text style={s.sectionTitle}>Aquarium appearance</Text>}
          {section === 'Appearance' && (
            <>
              <Text style={s.visualHeading}>🐠 Choose a 3D theme</Text>
              <Text style={s.visualSubtitle}>
                Choose a world with its own scenery. Your decorations stay right where you put them.
              </Text>
            </>
          )}
          <View style={s.visualGrid}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: appearance.themeId === null }}
              onPress={() =>
                change({
                  ...DEFAULT_APPEARANCE,
                  themeId: null,
                  bubbles: 'none',
                  decorations: appearance.decorations,
                  decorationInstances: appearance.decorationInstances,
                })
              }
              style={[s.visualCard, appearance.themeId === null && s.visualCardActive]}
            >
              <View
                style={[
                  s.visualArtwork,
                  { backgroundColor: '#086080', borderBottomColor: '#d9bb7a' },
                ]}
              >
                <Text style={s.visualEmoji}>🌊</Text>
                {appearance.themeId === null && <Text style={s.visualCheck}>✓</Text>}
              </View>
              <Text style={s.visualLabel}>Empty Aquarium</Text>
            </TouchableOpacity>
            {themes.map((theme) => (
              <TouchableOpacity
                key={theme.id}
                accessibilityRole="button"
                accessibilityState={{ selected: appearance.themeId === theme.id }}
                onPress={() =>
                  change({
                    themeId: theme.id,
                    background: theme.background,
                    substrate: theme.substrate,
                    lighting: theme.lighting,
                    bubbles: theme.bubbles,
                  })
                }
                style={[s.visualCard, appearance.themeId === theme.id && s.visualCardActive]}
              >
                <View
                  style={[
                    s.visualArtwork,
                    {
                      backgroundColor:
                        theme.id === 'magic-lagoon'
                          ? '#7353b4'
                          : theme.id === 'midnight-sea'
                            ? '#182e67'
                            : theme.id === 'ocean-garden'
                              ? '#168aa4'
                              : '#11a4b7',
                      borderBottomColor: '#d9bb7a',
                    },
                  ]}
                >
                  <Text style={s.visualEmoji}>{theme.emoji} 🐠</Text>
                  {appearance.themeId === theme.id && <Text style={s.visualCheck}>✓</Text>}
                </View>
                <Text style={s.visualLabel}>{theme.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {section === 'Appearance' && (
            <>
              <Text style={[s.visualSubtitle, { marginTop: 14 }]}>
                Choose a world, then make it your own below.
              </Text>
              {choiceCards(
                '🌊 Change the water color',
                'Choose the color of your underwater world.',
                'background',
                backgroundCards,
              )}
              {choiceCards(
                '🏖️ Choose your floor',
                'Pick the substrate for your aquarium.',
                'substrate',
                substrateCards,
              )}
              {choiceCards(
                '💡 Set the mood',
                'Choose how your underwater world shines!',
                'lighting',
                lightingCards,
              )}
              {choiceCards(
                '🫧 Add bubbles',
                'How bubbly should your aquarium be?',
                'bubbles',
                bubbleCards,
              )}
            </>
          )}
        </View>
      )}
      {section === 'Fish' && (
        <View style={s.panel}>
          <View style={s.fishSectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>🐠 Your Fish</Text>
              <Text style={s.muted}>
                {aquarium.fish?.length ?? 0} fish swimming in this aquarium
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onAddFish}
              style={s.fishAddButton}
            >
              <Text style={s.buttonText}>＋ Add Fish</Text>
            </TouchableOpacity>
          </View>
          {(aquarium.fish?.length ?? 0) === 0 ? (
            <View style={s.fishEmpty}>
              <Text style={{ fontSize: 44 }}>🐟</Text>
              <Text style={s.fishEmptyTitle}>Your aquarium is waiting for its first fish!</Text>
              <Text style={[s.muted, { textAlign: 'center' }]}>
                Draw, scan, or customize a fish to bring your underwater world to life.
              </Text>
              <TouchableOpacity onPress={onAddFish} style={s.fishAddButton}>
                <Text style={s.buttonText}>＋ Create Your First Fish</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={s.fishCards}>
              {(aquarium.fish ?? []).map((f) => (
                <View key={f.id} style={s.fishCard}>
                  <View
                    style={[
                      s.fishArtwork,
                      {
                        backgroundColor:
                          f.bodyColor && /^#[0-9a-fA-F]{6}$/.test(f.bodyColor)
                            ? f.bodyColor
                            : '#12678d',
                      },
                    ]}
                  >
                    <Text style={s.fishArtworkEmoji}>🐠</Text>
                  </View>
                  <View style={s.fishCardBody}>
                    <Text style={s.fishCardName} numberOfLines={1}>
                      {f.name || 'Unnamed fish'}
                    </Text>
                    <Text style={s.muted} numberOfLines={1}>
                      {f.species || 'Fish'}
                    </Text>
                    <Text style={s.fishCardMeta}>
                      {f.paintKey ? '🎨 Custom painted' : '🐟 In your aquarium'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
          <TouchableOpacity
            disabled={busy}
            accessibilityRole="button"
            onPress={async () => {
              try {
                const updated = await getAquarium(aquarium.id);
                setAquarium((prev) => ({
                  ...prev,
                  ...updated,
                  fish: updated.fish ?? prev.fish ?? [],
                }));
                onUpdated();
              } catch (error) {
                Alert.alert(
                  'Could not refresh fish',
                  error instanceof Error ? error.message : String(error),
                );
              }
            }}
            style={s.fishRefreshButton}
          >
            <Text style={s.fishRefreshText}>↻ Refresh fish list</Text>
          </TouchableOpacity>
        </View>
      )}
      {section === 'Decorations' && (
        <View style={s.panel}>
          <View style={s.decorationHeader}>
            <Text style={s.sectionTitle}>🪸 Pick a decoration</Text>
            <Text style={s.decorationCount}>{decorationInstances.length}/30</Text>
          </View>
          <Text style={s.muted}>Pick an object, then make it your own!</Text>
          <Text style={s.decorationSteps}>① Pick → ② Move → ③ Make it yours!</Text>
          <View style={s.decorationFilters}>
            {(['all', 'plants', 'rocks'] as const).map((category) => (
              <TouchableOpacity
                key={category}
                onPress={() => setDecorationCategory(category)}
                style={[
                  s.decorationFilter,
                  decorationCategory === category && s.decorationFilterActive,
                ]}
              >
                <Text style={s.buttonText}>
                  {category === 'all' ? '✨ All' : category === 'plants' ? '🌿 Plants' : '🪨 Rocks'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {decorationCatalog
            .filter(
              (asset) => decorationCategory === 'all' || asset.category === decorationCategory,
            )
            .map((asset) => (
              <TouchableOpacity
                key={asset.id}
                accessibilityRole="button"
                disabled={busy || decorationInstances.length >= 30}
                onPress={() => addDecoration(asset)}
                style={s.decorationCatalogCard}
              >
                <View style={s.decorationCatalogArt}>
                  <Text style={s.decorationCatalogEmoji}>{asset.emoji}</Text>
                  <Text style={s.decorationCatalogPlus}>＋</Text>
                </View>
                <Text style={s.decorationCatalogLabel}>{asset.label}</Text>
                <Text style={s.decorationCatalogAdd}>+ Add</Text>
              </TouchableOpacity>
            ))}
          {decorationInstances.length >= 30 && (
            <Text style={s.note}>Aquarium full — remove a decoration to add another.</Text>
          )}
          {decorationInstances.length > 0 && (
            <>
              <Text style={[s.sectionTitle, { marginTop: 24 }]}>Your decorations</Text>
              <View style={s.decorationItems}>
                {decorationInstances.map((d, index) => (
                  <TouchableOpacity
                    key={d.id}
                    onPress={() => setSelectedDecorationId(d.id)}
                    style={[s.decorationItem, selectedDecorationId === d.id && s.visualCardActive]}
                  >
                    <Text style={s.decorationItemText}>
                      {decorationCatalog.find((a) => a.id === d.assetId)?.emoji ?? '🪸'}{' '}
                      {decorationCatalog.find((a) => a.id === d.assetId)?.label ?? d.assetId}{' '}
                      {index + 1}
                    </Text>
                    <Text style={s.muted}>
                      {selectedDecorationId === d.id ? '✓ Selected' : 'Edit →'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          {selectedDecoration && (
            <View style={s.decorationEditor}>
              <Text style={s.sectionTitle}>Move & customize</Text>
              <Text style={s.muted}>
                Position and appearance are saved to the same 3D decoration data as the web editor.
              </Text>
              {stepper(
                '↔ Horizontal position',
                `${Math.round(selectedDecoration.x * 100)}%`,
                () =>
                  updateDecoration(selectedDecoration.id, {
                    x: adjust(selectedDecoration.x, -0.05, 0.06, 0.94),
                  }),
                () =>
                  updateDecoration(selectedDecoration.id, {
                    x: adjust(selectedDecoration.x, 0.05, 0.06, 0.94),
                  }),
              )}
              {stepper(
                '↕ Depth',
                `${Math.round(selectedDecoration.depth * 100)}%`,
                () =>
                  updateDecoration(selectedDecoration.id, {
                    depth: adjust(selectedDecoration.depth, -0.05, 0.06, 0.94),
                  }),
                () =>
                  updateDecoration(selectedDecoration.id, {
                    depth: adjust(selectedDecoration.depth, 0.05, 0.06, 0.94),
                  }),
              )}
              {stepper(
                '📏 Size',
                `${Math.round(selectedDecoration.scale * 100)}%`,
                () =>
                  updateDecoration(selectedDecoration.id, {
                    scale: adjust(
                      selectedDecoration.scale,
                      -0.05,
                      0.5,
                      decorationCatalog.find((a) => a.id === selectedDecoration.assetId)
                        ?.maxScale ?? 1.8,
                    ),
                  }),
                () =>
                  updateDecoration(selectedDecoration.id, {
                    scale: adjust(
                      selectedDecoration.scale,
                      0.05,
                      0.5,
                      decorationCatalog.find((a) => a.id === selectedDecoration.assetId)
                        ?.maxScale ?? 1.8,
                    ),
                  }),
              )}
              {stepper(
                '🔄 Rotation',
                `${Math.round((selectedDecoration.rotation * 180) / Math.PI)}°`,
                () =>
                  updateDecoration(selectedDecoration.id, {
                    rotation: adjust(selectedDecoration.rotation, -Math.PI / 12, -Math.PI, Math.PI),
                  }),
                () =>
                  updateDecoration(selectedDecoration.id, {
                    rotation: adjust(selectedDecoration.rotation, Math.PI / 12, -Math.PI, Math.PI),
                  }),
              )}
              <Text style={[s.groupTitle, { marginTop: 14 }]}>🎨 Pick a color</Text>
              <View style={s.decorationColors}>
                {['#739fc8', '#43ca78', '#ff83a9', '#ffcf64', '#aa8be8', '#ff9466'].map((color) => (
                  <TouchableOpacity
                    key={color}
                    accessibilityLabel={`Decoration color ${color}`}
                    onPress={() => updateDecoration(selectedDecoration.id, { color })}
                    style={[
                      s.decorationColor,
                      { backgroundColor: color },
                      selectedDecoration.color?.toLowerCase() === color &&
                        s.decorationColorSelected,
                    ]}
                  />
                ))}
              </View>
              <TouchableOpacity
                onPress={() => {
                  change({
                    decorationInstances: decorationInstances.filter(
                      (d) => d.id !== selectedDecoration.id,
                    ),
                  });
                  setSelectedDecorationId(null);
                }}
                style={s.decorationRemove}
              >
                <Text style={s.buttonText}>Remove decoration</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
      {section === 'Feeding' && (
        <View style={s.panel}>
          <Text style={s.sectionTitle}>Feeding time 🫧</Text>
          <Text style={s.muted}>Drop food into your aquarium and watch your fish swim over.</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Feed fish"
            disabled={feeding || feedRemaining > 0 || (aquarium.fish?.length ?? 0) === 0}
            onPress={feedFish}
            style={[
              s.button,
              {
                marginTop: 16,
                alignSelf: 'flex-start',
                opacity: feeding || feedRemaining > 0 || !(aquarium.fish?.length ?? 0) ? 0.55 : 1,
              },
            ]}
          >
            <Text style={s.buttonText}>
              {feeding ? 'Feeding…' : feedRemaining > 0 ? `Wait ${feedRemaining}s` : '🍽 Feed Fish'}
            </Text>
          </TouchableOpacity>
          {(aquarium.fish?.length ?? 0) === 0 && (
            <Text style={s.note}>Add some fish before feeding.</Text>
          )}
          {!!feedError && <Text style={[s.note, { color: '#ff9c9c' }]}>{feedError}</Text>}
          <Text style={[s.muted, { marginTop: 16 }]}>
            Feeding also reaches connected web aquariums and TV displays through the existing live
            event.
          </Text>
        </View>
      )}
      {section === 'Settings' && (
        <View style={s.panel}>
          <Text style={s.sectionTitle}>Aquarium Settings</Text>
          <Text style={s.groupTitle}>Aquarium name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={100}
            style={s.input}
            placeholderTextColor={palette.muted}
          />
          <TouchableOpacity
            disabled={busy || !name.trim() || name.trim() === aquarium.name}
            onPress={saveName}
            style={s.button}
          >
            <Text style={s.buttonText}>Save Name</Text>
          </TouchableOpacity>
          <Text style={[s.groupTitle, { marginTop: 24 }]}>Default aquarium</Text>
          <Text style={s.muted}>Your default aquarium is selected first when creating fish.</Text>
          <TouchableOpacity
            disabled={busy || aquarium.isDefault}
            onPress={makeDefault}
            style={s.outlineButton}
          >
            <Text style={s.buttonText}>{aquarium.isDefault ? '✓ Default' : 'Set as Default'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {dirty && (
        <View style={s.saveBar}>
          <Text style={s.muted}>Unsaved aquarium changes</Text>
          <View style={s.saveActions}>
            <TouchableOpacity
              onPress={() => {
                setAppearance(saved);
                setMessage('');
              }}
              style={s.outlineButton}
            >
              <Text style={s.buttonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={save} style={s.button}>
              {busy ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={s.buttonText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
      {!!message && <Text style={s.success}>{message}</Text>}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  decorationHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  decorationCount: {
    color: '#d8f3ff',
    backgroundColor: '#164b68',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  decorationSteps: {
    color: '#d8f3ff',
    backgroundColor: '#16536a',
    borderWidth: 1,
    borderColor: '#408ea3',
    padding: 13,
    borderRadius: 12,
    marginVertical: 18,
    textAlign: 'center',
    fontWeight: '700',
  },
  decorationFilters: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  decorationFilter: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: '#153c58',
    borderRadius: 12,
  },
  decorationFilterActive: { backgroundColor: '#087aa5' },
  decorationCatalogCard: {
    borderWidth: 2,
    borderColor: '#386986',
    backgroundColor: '#203f55',
    borderRadius: 16,
    padding: 10,
    marginBottom: 12,
    alignItems: 'center',
  },
  decorationCatalogArt: {
    height: 95,
    width: '100%',
    borderRadius: 12,
    backgroundColor: '#7db4cc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  decorationCatalogEmoji: { fontSize: 40 },
  decorationCatalogPlus: {
    position: 'absolute',
    right: 12,
    bottom: 8,
    fontSize: 28,
    color: '#004e77',
    fontWeight: '900',
  },
  decorationCatalogLabel: { color: '#f3f8ff', fontWeight: '800', fontSize: 17, marginTop: 8 },
  decorationCatalogAdd: {
    color: '#05354a',
    backgroundColor: '#a3eef4',
    fontWeight: '800',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 8,
  },
  decorationItems: { gap: 8 },
  decorationItem: {
    padding: 12,
    borderWidth: 2,
    borderColor: '#315f7a',
    backgroundColor: '#123e59',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  decorationItemText: { color: '#f3f8ff', fontWeight: '700' },
  decorationEditor: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#408ea3',
    borderRadius: 14,
    marginTop: 18,
  },
  decorationStepper: { marginTop: 16 },
  decorationStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  decorationStepButton: {
    backgroundColor: '#1179ae',
    borderRadius: 10,
    paddingHorizontal: 22,
    paddingVertical: 7,
  },
  decorationStepText: { color: 'white', fontSize: 24, fontWeight: '800' },
  decorationStepValue: { color: '#f3f8ff', fontSize: 16, fontWeight: '700' },
  decorationColors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  decorationColor: {
    width: 40,
    height: 40,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#345b71',
  },
  decorationColorSelected: { borderWidth: 4, borderColor: '#ffffff' },
  decorationRemove: {
    marginTop: 20,
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#8b3645',
  },

  visualGroup: { marginTop: 24 },
  visualHeading: { color: '#f3f8ff', fontSize: 18, fontWeight: '800', marginBottom: 7 },
  visualSubtitle: { color: '#b5d3e7', fontSize: 14, lineHeight: 21, marginBottom: 14 },
  visualGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  visualCard: {
    width: '48%',
    backgroundColor: '#173b54',
    borderColor: '#315f7a',
    borderWidth: 2,
    borderRadius: 16,
    padding: 7,
    marginBottom: 3,
  },
  visualCardActive: { borderColor: '#9deff2', backgroundColor: '#1a5265' },
  visualArtwork: {
    height: 104,
    borderRadius: 12,
    borderBottomWidth: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualEmoji: { fontSize: 34 },
  visualCheck: {
    position: 'absolute',
    right: 7,
    top: 4,
    color: '#e8ffff',
    fontSize: 23,
    fontWeight: '900',
  },
  visualLabel: {
    color: '#f3f8ff',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 5,
  },
  container: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 50 },
  editorHeader: { marginBottom: 14 },
  editorTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  headerBack: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2875a5',
  },
  headerButtonText: { color: '#f3f8ff', fontWeight: '700', fontSize: 14 },
  livePill: {
    backgroundColor: '#075f4e',
    borderRadius: 30,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerOutline: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#2875a5',
    borderRadius: 10,
  },
  headerPrimary: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    backgroundColor: '#167cc3',
    borderRadius: 10,
  },
  fishSectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  fishAddButton: {
    backgroundColor: '#167ec3',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fishEmpty: { alignItems: 'center', gap: 13, paddingVertical: 26, paddingHorizontal: 10 },
  fishEmptyTitle: { color: '#f3f8ff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  fishCards: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fishCard: {
    width: '47%',
    backgroundColor: '#063650',
    borderColor: '#28607d',
    borderWidth: 1,
    borderRadius: 15,
    overflow: 'hidden',
  },
  fishArtwork: { height: 112, alignItems: 'center', justifyContent: 'center' },
  fishArtworkEmoji: { fontSize: 48 },
  fishCardBody: { padding: 12, gap: 4 },
  fishCardName: { color: '#f3f8ff', fontSize: 16, fontWeight: '800' },
  fishCardMeta: { color: '#7bd3e9', fontSize: 11, marginTop: 4 },
  fishRefreshButton: { alignSelf: 'center', padding: 14, marginTop: 12 },
  fishRefreshText: { color: '#9dd9fa', fontWeight: '700' },
  emptyGuide: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2875a5',
    backgroundColor: '#083d5d',
    padding: 18,
    marginBottom: 22,
  },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: '#f3f8ff' },
  emptyCopy: { fontSize: 15, color: '#b5d3e7', lineHeight: 23, marginTop: 8 },
  addFishButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#167cc3',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 14,
  },
  themeSection: { marginTop: 8 },
  themeStrip: { gap: 9, paddingVertical: 4, paddingRight: 12 },
  themeTile: {
    width: 132,
    borderWidth: 1,
    borderColor: '#2875a5',
    borderRadius: 12,
    padding: 5,
    backgroundColor: '#073451',
    alignItems: 'center',
  },
  themeArt: {
    height: 82,
    width: '100%',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeArtIcon: { fontSize: 28 },
  check: {
    position: 'absolute',
    right: 8,
    top: 8,
    color: '#e7ffff',
    fontWeight: '900',
    fontSize: 20,
  },
  back: { color: '#9ed5f3', fontSize: 15, marginBottom: 18 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  title: { color: palette.white, fontWeight: '800', fontSize: 26, flex: 1 },
  live: { color: '#66d8bd', fontSize: 12 },
  tabScroll: { marginBottom: 16 },
  tabs: { gap: 8 },
  tab: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.border,
  },
  tabActive: { backgroundColor: '#0e628d', borderColor: '#249bdb' },
  tabText: { color: palette.white, fontWeight: '600' },
  preview: {
    height: 210,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  fish: { fontSize: 25 },
  previewNote: { color: palette.muted, fontSize: 12, marginTop: 8, marginBottom: 20 },
  panel: {
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    padding: 16,
  },
  sectionTitle: { color: palette.white, fontSize: 20, fontWeight: '800', marginBottom: 12 },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  themes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  theme: {
    width: '47%',
    minHeight: 94,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#063b5b',
    padding: 10,
  },
  themeActive: { borderColor: '#45d0f9', backgroundColor: '#095d83' },
  themeEmoji: { fontSize: 32 },
  themeLabel: { color: palette.white, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  group: { marginTop: 20 },
  groupTitle: { color: palette.white, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#063b5b',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
  },
  chipActive: { backgroundColor: '#0879a7', borderColor: '#48c6e8' },
  chipText: { color: palette.white, textTransform: 'capitalize' },
  fishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: palette.border,
  },
  fishEmoji: { fontSize: 28 },
  fishName: { color: palette.white, fontWeight: '700' },
  note: { color: palette.muted, marginTop: 18, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#05253d',
    borderRadius: 10,
    padding: 13,
    color: palette.white,
    marginBottom: 12,
  },
  button: {
    backgroundColor: palette.blue,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  outlineButton: {
    borderColor: '#2875a5',
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: { color: palette.white, fontWeight: '700' },
  saveBar: {
    padding: 16,
    marginTop: 16,
    backgroundColor: palette.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
  },
  saveActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  success: { color: '#7ff0b6', marginTop: 16 },
});
