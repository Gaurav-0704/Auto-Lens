/**
 * HistoryScreen — list saved scans, each showing a summary + expandable VehicleCard.
 */

import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {plateApi} from '../services/api';
import {ScanRecord} from '../types';
import VehicleCard from '../components/VehicleCard';

interface Props {
  refreshTrigger?: number;
}

const HistoryScreen: React.FC<Props> = ({refreshTrigger}) => {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [total, setTotal] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const res = await plateApi.getScans(100, 0);
      setScans(res.scans);
      setTotal(res.total);
    } catch (e: any) {
      console.warn('load scans failed', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshTrigger]);

  const search = async () => {
    if (!query.trim()) {
      load();
      return;
    }
    try {
      setLoading(true);
      const res = await plateApi.searchScans(query);
      setScans(res.scans);
      setTotal(res.total);
    } catch {
      Alert.alert('Search Failed');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const toggleExpand = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deleteOne = (id: string, plateText: string) => {
    Alert.alert('Delete scan', `Remove "${plateText}" from history?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await plateApi.deleteScan(id);
            setScans(scans.filter(s => s.id !== id));
            setTotal(total - 1);
          } catch {
            Alert.alert('Error', 'Could not delete.');
          }
        },
      },
    ]);
  };

  const clearAll = () => {
    if (!scans.length) return;
    Alert.alert('Clear all history', 'Delete every saved scan?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: async () => {
          try {
            await plateApi.clearAllScans();
            setScans([]);
            setTotal(0);
          } catch {
            Alert.alert('Error', 'Could not clear.');
          }
        },
      },
    ]);
  };

  const formatAgo = (ts: string) => {
    const date = new Date(ts);
    const diff = Date.now() - date.getTime();
    if (diff < 60_000) return 'just now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
    return date.toLocaleDateString();
  };

  const renderItem = ({item}: {item: ScanRecord}) => {
    const isOpen = expanded.has(item.id);
    const conf = Math.round((item.confidence || 0) * 100);
    const confColor = conf >= 80 ? '#10B981' : conf >= 60 ? '#F59E0B' : '#EF4444';

    return (
      <View style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.plateTag}>
            <Text style={styles.plateText}>{item.plate_text}</Text>
            {item.state ? <Text style={styles.stateChip}>{item.state}</Text> : null}
          </View>
          <TouchableOpacity onPress={() => deleteOne(item.id, item.plate_text)}>
            <Text style={styles.deleteIcon}>🗑</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBlock}>
            <Text style={styles.summaryLabel}>Vehicle</Text>
            <Text style={styles.summaryValue} numberOfLines={1}>
              {item.vehicle
                ? `${item.vehicle.year ?? ''} ${item.vehicle.make ?? ''} ${item.vehicle.model ?? ''}`.trim() ||
                  '—'
                : '—'}
            </Text>
          </View>
          <View style={styles.summaryBlock}>
            <Text style={styles.summaryLabel}>Confidence</Text>
            <Text style={[styles.summaryValue, {color: confColor}]}>{conf}%</Text>
          </View>
          <View style={styles.summaryBlock}>
            <Text style={styles.summaryLabel}>When</Text>
            <Text style={styles.summaryValue}>{formatAgo(item.timestamp)}</Text>
          </View>
        </View>

        {item.vehicle ? (
          <>
            <TouchableOpacity
              style={styles.expandBtn}
              onPress={() => toggleExpand(item.id)}>
              <Text style={styles.expandText}>
                {isOpen ? 'Hide details ▴' : 'Show details ▾'}
              </Text>
            </TouchableOpacity>
            {isOpen ? <VehicleCard vehicle={item.vehicle} /> : null}
          </>
        ) : null}
      </View>
    );
  };

  const renderHeader = () => (
    <View style={styles.headerSection}>
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search plates..."
          placeholderTextColor="#6B7280"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              setQuery('');
              load();
            }}>
            <Text style={styles.clearSearch}>✕</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={styles.statsBar}>
        <Text style={styles.totalText}>{total} scan{total !== 1 ? 's' : ''}</Text>
        {scans.length > 0 ? (
          <TouchableOpacity onPress={clearAll}>
            <Text style={styles.clearAllText}>Clear All</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyTitle}>No Scans Yet</Text>
      <Text style={styles.emptySub}>Your saved plates will appear here.</Text>
    </View>
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Loading history...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={scans}
        keyExtractor={s => s.id}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#818CF8"
            colors={['#818CF8']}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0A0A0F'},
  loading: {
    flex: 1,
    backgroundColor: '#0A0A0F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {color: '#9CA3AF', fontSize: 15},
  list: {padding: 20, paddingBottom: 120},
  headerSection: {marginBottom: 16},
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 12,
  },
  searchIcon: {fontSize: 16, marginRight: 10},
  searchInput: {flex: 1, color: '#E5E7EB', fontSize: 15, padding: 0},
  clearSearch: {color: '#6B7280', fontSize: 16, paddingLeft: 10},
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalText: {color: '#9CA3AF', fontSize: 13, fontWeight: '600'},
  clearAllText: {color: '#EF4444', fontSize: 13, fontWeight: '700'},
  card: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  plateTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEFCE8',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#111827',
    gap: 8,
  },
  plateText: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  stateChip: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  deleteIcon: {fontSize: 18, padding: 6},
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  summaryBlock: {flex: 1},
  summaryLabel: {
    color: '#6B7280',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  summaryValue: {color: '#E5E7EB', fontSize: 13, fontWeight: '600'},
  expandBtn: {
    borderTopWidth: 1,
    borderTopColor: '#27272A',
    marginTop: 12,
    paddingTop: 10,
    alignItems: 'center',
  },
  expandText: {color: '#818CF8', fontSize: 13, fontWeight: '700'},
  empty: {alignItems: 'center', paddingVertical: 60},
  emptyIcon: {fontSize: 56, marginBottom: 16, opacity: 0.5},
  emptyTitle: {color: '#E5E7EB', fontSize: 20, fontWeight: '700', marginBottom: 6},
  emptySub: {color: '#6B7280', fontSize: 14},
});

export default HistoryScreen;
