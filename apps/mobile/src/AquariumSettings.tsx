import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Aquarium, renameAquarium } from './api';

type Props = {
  aquarium: Aquarium;
  onClose: () => void;
  onUpdated: (aquarium: Aquarium) => void;
  onTV: () => void;
};
const C = {
  bg: '#052d4b',
  panel: '#0d2d44',
  border: '#285873',
  text: '#f2f8ff',
  muted: '#9ebbd0',
  blue: '#208fe4',
};
export default function AquariumSettings({ aquarium, onClose, onUpdated, onTV }: Props) {
  const [draft, setDraft] = useState(aquarium.name);
  const [saving, setSaving] = useState(false);
  const changed = draft.trim().length > 0 && draft.trim() !== aquarium.name;
  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    try {
      const updated = await renameAquarium(aquarium.id, draft.trim());
      onUpdated({ ...aquarium, ...updated, name: draft.trim() });
    } catch (e) {
      Alert.alert('Unable to rename aquarium', String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        <View>
          <Text style={s.title}>Aquarium Settings</Text>
          <Text style={s.muted}>Manage your aquarium</Text>
        </View>
        <TouchableOpacity accessibilityLabel="Close settings" style={s.close} onPress={onClose}>
          <Text style={s.closeText}>×</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.stats}>
          <View style={s.stat}>
            <Text style={s.muted}>Aquarium</Text>
            <Text style={s.statValue}>{aquarium.name}</Text>
          </View>
          <View style={s.stat}>
            <Text style={s.muted}>Fish</Text>
            <Text style={s.statValue}>{aquarium.fish.length}</Text>
          </View>
        </View>
        <View style={s.card}>
          <Text style={s.cardTitle}>Rename Aquarium</Text>
          <Text style={s.muted}>Give your aquarium a new name.</Text>
          <Text style={s.label}>Aquarium name</Text>
          <TextInput
            style={s.input}
            value={draft}
            maxLength={50}
            onChangeText={setDraft}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={save}
          />
          <TouchableOpacity
            style={[s.action, (!changed || saving) && s.disabled]}
            disabled={!changed || saving}
            onPress={save}
          >
            <Text style={s.actionText}>{saving ? 'Saving...' : 'Save Name'}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.card}>
          <View style={s.cardRow}>
            <Text style={s.cardTitle}>TV Broadcast</Text>
            <View style={s.status}>
              <Text style={s.statusText}>● Not connected</Text>
            </View>
          </View>
          <Text style={s.muted}>Manage your aquarium on a connected TV.</Text>
          <TouchableOpacity style={s.action} onPress={onTV}>
            <Text style={s.actionText}>Go to TV Broadcast</Text>
          </TouchableOpacity>
          <Text style={s.note}>Live pairing status will be connected later.</Text>
        </View>
        <View style={[s.card, s.danger]}>
          <Text style={[s.cardTitle, { color: '#ff9b9b' }]}>Danger Zone</Text>
          <Text style={s.dangerTitle}>Release All Fish</Text>
          <Text style={s.muted}>Remove all {aquarium.fish.length} fish from this aquarium.</Text>
          <TouchableOpacity
            style={s.dangerButton}
            onPress={() =>
              Alert.alert(
                'Not available yet',
                'Release All Fish will be connected to the existing API after its confirmation flow is ported.',
              )
            }
          >
            <Text style={s.dangerText}>Release All Fish</Text>
          </TouchableOpacity>
          <View style={s.separator} />
          <Text style={s.dangerTitle}>Delete Aquarium</Text>
          <Text style={s.muted}>Permanently delete this aquarium and all its fish.</Text>
          <TouchableOpacity
            style={s.dangerButton}
            onPress={() =>
              Alert.alert(
                'Not available yet',
                'Deletion requires verifying the TV broadcast state and the existing confirmation flow.',
              )
            }
          >
            <Text style={s.dangerText}>Delete Aquarium</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <View style={s.footer}>
        <TouchableOpacity style={s.done} onPress={onClose}>
          <Text style={s.actionText}>Done</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    backgroundColor: '#071f32',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 26, fontWeight: '800', color: C.text },
  muted: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
  close: {
    height: 43,
    width: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    backgroundColor: '#133d59',
  },
  closeText: { fontSize: 28, color: C.text },
  body: { padding: 22, paddingBottom: 40, gap: 20 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, backgroundColor: '#153e5b', padding: 17, borderRadius: 14 },
  statValue: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 7 },
  card: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  cardTitle: { fontSize: 19, fontWeight: '800', color: C.text },
  label: { fontSize: 14, color: '#d4e9f8', fontWeight: '600', marginTop: 8 },
  input: {
    backgroundColor: '#061f32',
    borderColor: '#356985',
    borderWidth: 1,
    borderRadius: 11,
    color: C.text,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 16,
  },
  action: {
    backgroundColor: '#1b6697',
    padding: 15,
    borderRadius: 11,
    alignItems: 'center',
    marginTop: 3,
  },
  disabled: { opacity: 0.55 },
  actionText: { color: C.text, fontWeight: '700', fontSize: 15 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  status: {
    backgroundColor: '#104d4d',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  statusText: { fontSize: 11, color: '#b5e8d6' },
  note: { fontSize: 12, color: C.muted },
  danger: { borderColor: '#7b3449', backgroundColor: '#132538' },
  dangerTitle: { color: C.text, fontWeight: '700', fontSize: 16, marginTop: 8 },
  dangerButton: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#b45b66',
    alignItems: 'center',
  },
  dangerText: { color: '#ffb5bd', fontWeight: '700' },
  separator: { height: 1, backgroundColor: '#573747', marginVertical: 7 },
  footer: { backgroundColor: '#071f32', borderTopWidth: 1, borderColor: C.border, padding: 16 },
  done: { backgroundColor: C.blue, borderRadius: 12, alignItems: 'center', padding: 15 },
});
