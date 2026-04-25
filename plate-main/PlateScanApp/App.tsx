/**
 * PlateScanApp - License Plate Detection App
 * Modern UI with YOLOv8 + OCR backend
 */

import React, {useState, useCallback} from 'react';
import {
  SafeAreaView,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  StatusBar,
} from 'react-native';

import {ScanScreen, HistoryScreen} from './src/screens';

type TabType = 'scan' | 'history';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('scan');
  const [historyRefresh, setHistoryRefresh] = useState(0);

  const handleScanSaved = useCallback(() => {
    setHistoryRefresh(prev => prev + 1);
  }, []);

  const renderScreen = () => {
    switch (activeTab) {
      case 'scan':
        return <ScanScreen onScanSaved={handleScanSaved} />;
      case 'history':
        return <HistoryScreen refreshTrigger={historyRefresh} />;
      default:
        return <ScanScreen onScanSaved={handleScanSaved} />;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0F" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.logoIcon}>🚘</Text>
        <View>
          <Text style={styles.title}>PlateScan</Text>
          <Text style={styles.subtitle}>AI License Plate Reader</Text>
        </View>
      </View>

      {/* Screen Content */}
      <View style={styles.content}>
        {renderScreen()}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'scan' && styles.activeTab]}
          onPress={() => setActiveTab('scan')}>
          <Text style={styles.tabIcon}>📷</Text>
          <Text style={[styles.tabLabel, activeTab === 'scan' && styles.activeTabLabel]}>
            Scan
          </Text>
          {activeTab === 'scan' && <View style={styles.tabIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.activeTab]}
          onPress={() => setActiveTab('history')}>
          <Text style={styles.tabIcon}>📋</Text>
          <Text style={[styles.tabLabel, activeTab === 'history' && styles.activeTabLabel]}>
            History
          </Text>
          {activeTab === 'history' && <View style={styles.tabIndicator} />}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 20,
    paddingHorizontal: 24,
    backgroundColor: '#0A0A0F',
    borderBottomWidth: 1,
    borderBottomColor: '#18181B',
  },
  logoIcon: {
    fontSize: 36,
    marginRight: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#18181B',
    paddingBottom: 30,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#27272A',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    position: 'relative',
  },
  activeTab: {},
  tabIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  tabLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '600',
  },
  activeTabLabel: {
    color: '#818CF8',
  },
  tabIndicator: {
    position: 'absolute',
    top: -12,
    width: 40,
    height: 3,
    backgroundColor: '#818CF8',
    borderRadius: 2,
  },
});

export default App;
