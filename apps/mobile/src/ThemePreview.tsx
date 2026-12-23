import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Aquarium } from './api';
const PALETTE: Record<string, { sky: string; floor: string; floorHeight: number; plant: string }> =
  {
    'sunny-reef': { sky: '#0082c4', floor: '#f0c36d', floorHeight: 21, plant: '#ff7261' },
    'ocean-garden': { sky: '#08758b', floor: '#d9c08a', floorHeight: 19, plant: '#4cc779' },
    'midnight-sea': { sky: '#102956', floor: '#293c68', floorHeight: 18, plant: '#2b9fb1' },
    'magic-lagoon': { sky: '#6843a2', floor: '#c1a5d7', floorHeight: 20, plant: '#f47e87' },
    'empty-aquarium': { sky: '#08638b', floor: '#d4bd94', floorHeight: 19, plant: '#3583a1' },
  };
export default function ThemePreview({ aquarium }: { aquarium: Aquarium }) {
  const id = aquarium.appearance?.themeId || aquarium.themeId || 'sunny-reef';
  const t = PALETTE[id] || PALETTE['sunny-reef'];
  const count = Math.min(aquarium.fish.length, 7);
  return (
    <View style={[s.root, { backgroundColor: t.sky }]}>
      <View style={s.rayOne} />
      <View style={s.rayTwo} />
      <View style={s.rayThree} />
      <View style={[s.floor, { backgroundColor: t.floor, height: t.floorHeight }]} />
      {id === 'magic-lagoon' ? (
        <>
          <View style={[s.mushroom, { left: '25%' }]}>
            <View style={s.mushroomCap} />
            <View style={s.mushroomStem} />
          </View>
          <View style={[s.mushroom, { right: '22%' }]}>
            <View style={s.mushroomCap} />
            <View style={s.mushroomStem} />
          </View>
        </>
      ) : (
        <>
          {[14, 47, 80].map((left, i) => (
            <View
              key={i}
              style={[
                s.plant,
                {
                  left: `${left}%`,
                  backgroundColor: t.plant,
                  height: 26 + i * 6,
                  transform: [{ rotate: i % 2 ? '20deg' : '-18deg' }],
                },
              ]}
            />
          ))}
        </>
      )}
      {Array.from({ length: count }, (_, i) => {
        const left = 14 + (i % 4) * 21;
        const top = 29 + Math.floor(i / 4) * 27 + (i % 2) * 7;
        return (
          <View
            key={i}
            style={[
              s.fish,
              {
                left: `${left}%`,
                top: `${top}%`,
                transform: [{ scale: i % 3 === 0 ? 1.15 : 0.85 }],
              },
            ]}
          >
            <View style={s.tail} />
            <View style={s.body}>
              <View style={s.eye} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  root: { height: '100%', width: '100%', overflow: 'hidden', borderRadius: 12 },
  rayOne: {
    position: 'absolute',
    left: '13%',
    top: -80,
    height: 350,
    width: 52,
    backgroundColor: '#ffffff12',
    transform: [{ rotate: '27deg' }],
  },
  rayTwo: {
    position: 'absolute',
    left: '47%',
    top: -70,
    height: 350,
    width: 44,
    backgroundColor: '#ffffff15',
    transform: [{ rotate: '27deg' }],
  },
  rayThree: {
    position: 'absolute',
    right: '6%',
    top: -70,
    height: 350,
    width: 38,
    backgroundColor: '#ffffff0d',
    transform: [{ rotate: '27deg' }],
  },
  floor: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 50,
    borderTopRightRadius: 25,
  },
  plant: { position: 'absolute', bottom: 12, width: 9, borderRadius: 9 },
  fish: { position: 'absolute', width: 54, height: 34, flexDirection: 'row', alignItems: 'center' },
  body: {
    height: 28,
    width: 39,
    backgroundColor: '#4095e9',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#99d7ff',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 7,
  },
  eye: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#082b4c',
    borderWidth: 1.5,
    borderColor: 'white',
  },
  tail: {
    width: 0,
    height: 0,
    borderTopWidth: 13,
    borderBottomWidth: 13,
    borderRightWidth: 16,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#338bdf',
    marginRight: -2,
  },
  mushroom: { position: 'absolute', bottom: 15, width: 32, height: 33, alignItems: 'center' },
  mushroomCap: {
    height: 19,
    width: 31,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 17,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    backgroundColor: '#f06b5b',
    zIndex: 2,
  },
  mushroomStem: {
    height: 17,
    width: 11,
    backgroundColor: '#fff2d4',
    borderRadius: 4,
    marginTop: -3,
  },
});
