import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export type StartingPoint = 'empty' | 'starter';
type Props = {
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onCreate: (name: string, startingPoint: StartingPoint) => void;
};
const C = { white: '#f4faff', muted: '#b1d0e5', border: '#367aa4' };
export default function CreateAquariumModal({ visible, busy, onClose, onCreate }: Props) {
  const [name, setName] = useState('');
  const [startingPoint, setStartingPoint] = useState<StartingPoint>('empty');
  const close = () => {
    if (busy) return;
    setName('');
    setStartingPoint('empty');
    onClose();
  };
  const submit = () => {
    if (!name.trim() || busy) return;
    onCreate(name.trim(), startingPoint);
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={s.overlay}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        <View style={s.dialog}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
            <View style={s.top}>
              <Text style={s.title}>Create an Aquarium</Text>
              <TouchableOpacity onPress={close} accessibilityLabel="Close" style={s.close}>
                <Text style={s.closeText}>×</Text>
              </TouchableOpacity>
            </View>
            <Text style={s.description}>Name your underwater world and choose how to begin.</Text>
            <Text style={s.label}>Aquarium Name</Text>
            <TextInput
              style={s.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Coral Paradise"
              placeholderTextColor="#86a5b9"
              maxLength={100}
              returnKeyType="done"
              autoCapitalize="words"
            />
            <Text style={s.question}>How would you like to start?</Text>
            <TouchableOpacity
              accessibilityRole="radio"
              accessibilityState={{ selected: startingPoint === 'empty' }}
              onPress={() => setStartingPoint('empty')}
              style={[s.option, startingPoint === 'empty' && s.optionSelected]}
            >
              <Text style={s.radio}>{startingPoint === 'empty' ? '◉' : '○'}</Text>
              <Text style={s.optionIcon}>◯</Text>
              <View style={s.optionCopy}>
                <Text style={s.optionTitle}>Empty Aquarium</Text>
                <Text style={s.optionDescription}>Start from scratch with water and light</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="radio"
              accessibilityState={{ selected: startingPoint === 'starter' }}
              onPress={() => setStartingPoint('starter')}
              style={[s.option, startingPoint === 'starter' && s.optionSelected]}
            >
              <Text style={s.radio}>{startingPoint === 'starter' ? '◉' : '○'}</Text>
              <Text style={s.optionIcon}>✦</Text>
              <View style={s.optionCopy}>
                <Text style={s.optionTitle}>Starter Theme</Text>
                <Text style={s.optionDescription}>Begin with a ready-made underwater world</Text>
              </View>
            </TouchableOpacity>
            <View style={s.actions}>
              <TouchableOpacity onPress={close} disabled={busy} style={[s.button, s.cancel]}>
                <Text style={s.buttonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={submit}
                disabled={busy || !name.trim()}
                style={[s.button, s.create, (!name.trim() || busy) && s.disabled]}
              >
                {busy ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={s.buttonText}>Create Aquarium</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: 'rgba(1,16,32,.74)',
  },
  dialog: {
    backgroundColor: '#0c3e67',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#3884b4',
    maxHeight: '88%',
    overflow: 'hidden',
  },
  content: { padding: 22, paddingBottom: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { color: C.white, fontSize: 25, fontWeight: '800', flex: 1 },
  close: {
    backgroundColor: '#2b608a',
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: 'white', fontSize: 27 },
  description: { fontSize: 15, lineHeight: 23, color: C.muted, marginTop: 8, marginBottom: 25 },
  label: { fontSize: 16, color: C.white, marginBottom: 8 },
  input: {
    backgroundColor: 'white',
    borderRadius: 12,
    height: 55,
    paddingHorizontal: 17,
    fontSize: 17,
    color: '#092f4b',
  },
  question: { fontSize: 18, fontWeight: '800', color: C.white, marginTop: 26, marginBottom: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: '#0b3152',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#346485',
    padding: 16,
    marginBottom: 10,
    minHeight: 90,
  },
  optionSelected: { borderColor: '#75d9ff', backgroundColor: '#164f77' },
  radio: { color: '#89e9ff', fontSize: 20 },
  optionIcon: { color: '#92e8ff', fontSize: 27, width: 32, textAlign: 'center' },
  optionCopy: { flex: 1 },
  optionTitle: { color: C.white, fontSize: 17, fontWeight: '800' },
  optionDescription: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 3 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 17 },
  button: {
    flex: 1,
    minHeight: 50,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  cancel: { backgroundColor: '#345e82' },
  create: { backgroundColor: '#2297cf' },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '800', fontSize: 14, textAlign: 'center' },
});
