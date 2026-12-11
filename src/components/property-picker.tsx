// "Which group does this go in?" — Home, Vehicles, etc. Used when adding or editing an item.

import { StyleSheet, View } from 'react-native';

import { useApp } from '@/data/store';

import { Chip, Txt } from './ui';

/** Short label for a property: "Home · 412 Maple St" → "Home". */
export function shortPropertyName(name: string): string {
  return name.split(' · ')[0];
}

export function PropertyPicker({
  value, onChange, label = 'Which group does it go in?',
}: { value: string; onChange: (propertyId: string) => void; label?: string }) {
  const { properties } = useApp();
  return (
    <View style={s.group}>
      <Txt bold>{label}</Txt>
      <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {properties.map((p) => (
          <Chip key={p.id} label={shortPropertyName(p.name)} selected={value === p.id} onPress={() => onChange(p.id)} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
