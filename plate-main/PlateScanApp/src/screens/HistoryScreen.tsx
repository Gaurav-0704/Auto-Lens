/**
 * History Screen - View saved scans
 */

import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  Platform,
} from 'react-native';
import {plateApi, ScanRecord} from '../services/api';

interface HistoryScreenProps {
  refreshTrigger?: number;
}

const HistoryScreen: React.FC<HistoryScreenProps> = ({refreshTrigger}) => {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [total, setTotal] = useState(0);

  const loadScans = useCallback(async () => {
    try {
      const response = await plateApi.getScans(100, 0);
      setScans(response.scans);
      setTotal(response.total);
    } catch (error) {
      console.error('Failed to load scans:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadScans();
  }, [loadScans, refreshTrigger]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadScans();
  }, [loadScans]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      loadScans();
      return;
    }

    try {
      setLoading(true);
      const response = await plateApi.searchScans(searchQuery);
      setScans(response.scans);
      setTotal(response.total);
    } catch (error) {
      Alert.alert('Search Failed', 'Could not search scans.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (scanId: string, plateText: string) => {
    Alert.alert(
      'Delete Scan',
      `Are you sure you want to delete "${plateText}"?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await plateApi.deleteScan(scanId);
              setScans(scans.filter(s => s.id !== scanId));
              setTotal(total - 1);
            } catch (error) {
              Alert.alert('Error', 'Failed to delete scan.');
            }
          },
        },
      ],
    );
  };

  const handleClearAll = () => {
    if (scans.length === 0) return;

    Alert.alert(
      'Clear All History',
      'This will delete all saved scans. This action cannot be undone.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              await plateApi.clearAllScans();
              setScans([]);
              setTotal(0);
            } catch (error) {
              Alert.alert('Error', 'Failed to clear history.');
            }
          },
        },
      ],
    );
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const getConfidenceColor = (confidence: number) => {
    const percent = confidence * 100;
    if (percent >= 80) return '#10B981';
    if (percent >= 60) return '#F59E0B';
    return '#EF4444';
  };

  const renderScanItem = ({item}: {item: ScanRecord}) => (
    <View style={styles.scanCard}>
      <View style={styles.scanHeader}>
        <View style={styles.plateTag}>
          <Text style={styles.plateText}>{item.plate_text}</Text>
        </View>
        <TouchableOpacity
          style={styles.deleteBtn}
          onPress={() => handleDelete(item.id, item.plate_text)}>
          <Text style={styles.deleteIcon}>🗑</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scanDetails}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>⏱ Time</Text>
          <Text style={styles.detailValue}>{formatDate(item.timestamp)}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>📊 Confidence</Text>
          <View style={[styles.confidencePill, {backgroundColor: getConfidenceColor(item.confidence)}]}>
            <Text style={styles.confidenceValue}>{Math.round(item.confidence * 100)}%</Text>
          </View>
        </View>
        {item.location && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>📍 Location</Text>
            <Text style={styles.detailValue}>{item.location}</Text>
          </View>
        )}
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyTitle}>No Scans Yet</Text>
      <Text style={styles.emptySub}>
        Scanned license plates will appear here
      </Text>
    </View>
  );

  const renderHeader = () => (
    <View style={styles.headerSection}>
      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search plates..."
          placeholderTextColor="#6B7280"
          value={searchQuery}
          onChangeText={setSearchQuery}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => {setSearchQuery(''); loadScans();}}>
            <Text style={styles.clearSearch}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Stats & Clear */}
      <View style={styles.statsBar}>
        <Text style={styles.totalText}>{total} scan{total !== 1 ? 's' : ''}</Text>
        {scans.length > 0 && (
          <TouchableOpacity onPress={handleClearAll}>
            <Text style={styles.clearAllText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading history...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={scans}
        renderItem={renderScanItem}
        keyExtractor={item => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.listContent}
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
  container: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0A0A0F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#9CA3AF',
    fontSize: 16,
  },
  listContent: {
    padding: 20,
    paddingBottom: 100,
  },
  headerSection: {
    marginBottom: 20,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    color: '#E5E7EB',
    fontSize: 16,
    padding: 0,
  },
  clearSearch: {
    color: '#6B7280',
    fontSize: 18,
    paddingLeft: 12,
  },
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  clearAllText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600',
  },
  scanCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  scanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  plateTag: {
    backgroundColor: '#FEFCE8',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#1E293B',
  },
  plateText: {
    color: '#1E293B',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 2,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  deleteBtn: {
    padding: 8,
  },
  deleteIcon: {
    fontSize: 20,
  },
  scanDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    color: '#6B7280',
    fontSize: 14,
  },
  detailValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '500',
  },
  confidencePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  confidenceValue: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 20,
    opacity: 0.5,
  },
  emptyTitle: {
    color: '#E5E7EB',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptySub: {
    color: '#6B7280',
    fontSize: 15,
    textAlign: 'center',
  },
});

export default HistoryScreen;

