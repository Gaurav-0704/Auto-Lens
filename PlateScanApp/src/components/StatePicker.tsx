/**
 * Simple modal state-picker for US states. No deps.
 */

import React, {useMemo, useState} from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {US_STATES} from '../types';

interface Props {
  value: string;
  onChange: (code: string) => void;
  label?: string;
}

const StatePicker: React.FC<Props> = ({value, onChange, label}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = US_STATES.find(s => s.code === value);

  const filtered = useMemo(() => {
    if (!query.trim()) return US_STATES;
    const q = query.toLowerCase();
    return US_STATES.filter(
      s => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setOpen(true)}
        activeOpacity={0.7}>
        <Text style={styles.triggerCode}>{value || '—'}</Text>
        <Text style={styles.triggerName}>
          {selected ? selected.name : 'Select state'}
        </Text>
        <Text style={styles.triggerChevron}>▾</Text>
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select State</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              placeholder="Search..."
              placeholderTextColor="#6B7280"
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
              autoFocus
            />
            <FlatList
              data={filtered}
              keyExtractor={i => i.code}
              renderItem={({item}) => (
                <TouchableOpacity
                  style={[
                    styles.item,
                    item.code === value && styles.itemActive,
                  ]}
                  onPress={() => {
                    onChange(item.code);
                    setOpen(false);
                    setQuery('');
                  }}>
                  <Text style={styles.itemCode}>{item.code}</Text>
                  <Text style={styles.itemName}>{item.name}</Text>
                </TouchableOpacity>
              )}
              keyboardShouldPersistTaps="handled"
            />
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  label: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  triggerCode: {
    color: '#818CF8',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  triggerName: {
    color: '#E5E7EB',
    fontSize: 14,
    flex: 1,
  },
  triggerChevron: {
    color: '#9CA3AF',
    fontSize: 18,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F0F12',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
    maxHeight: '75%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sheetTitle: {
    color: '#F3F4F6',
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    color: '#9CA3AF',
    fontSize: 20,
    paddingHorizontal: 8,
  },
  searchInput: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#E5E7EB',
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#18181B',
  },
  itemActive: {
    backgroundColor: '#1E1B4B',
    borderRadius: 8,
  },
  itemCode: {
    color: '#818CF8',
    fontSize: 14,
    fontWeight: '800',
    width: 32,
  },
  itemName: {
    color: '#E5E7EB',
    fontSize: 15,
  },
});

export default StatePicker;
