// Owner: Sai Pranay Gundu
// AutoLens — React Native shell. Three tabs: Scan / History / Settings.

import React, {useCallback, useState} from 'react';
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {HistoryScreen, ScanScreen, SettingsScreen} from './src/screens';

type Tab = 'scan' | 'history' | 'settings';

const App: React.FC = () => {
  const [tab, setTab] = useState<Tab>('scan');
  const [historyBump, setHistoryBump] = useState(0);

  const bumpHistory = useCallback(() => setHistoryBump(v => v + 1), []);

  const Screen = () => {
    switch (tab) {
      case 'scan':
        return <ScanScreen onScanSaved={bumpHistory} />;
      case 'history':
        return <HistoryScreen refreshTrigger={historyBump} />;
      case 'settings':
        return <SettingsScreen />;
    }
  };

  const TabBtn = ({
    id,
    label,
    icon,
  }: {
    id: Tab;
    label: string;
    icon: string;
  }) => (
    <TouchableOpacity
      style={styles.tab}
      onPress={() => setTab(id)}
      activeOpacity={0.75}>
      <Text style={styles.tabIcon}>{icon}</Text>
      <Text style={[styles.tabLabel, tab === id && styles.activeTabLabel]}>
        {label}
      </Text>
      {tab === id ? <View style={styles.tabIndicator} /> : null}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0F" />

      <View style={styles.header}>
        <Text style={styles.logoIcon}>🚘</Text>
        <View>
          <Text style={styles.title}>AutoLens</Text>
          <Text style={styles.subtitle}>AI License Plate Reader · v2</Text>
        </View>
      </View>

      <View style={styles.content}>
        <Screen />
      </View>

      <View style={styles.tabBar}>
        <TabBtn id="scan" label="Scan" icon="📷" />
        <TabBtn id="history" label="History" icon="📋" />
        <TabBtn id="settings" label="Settings" icon="⚙️" />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0A0A0F'},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 20,
    paddingHorizontal: 22,
    borderBottomWidth: 1,
    borderBottomColor: '#18181B',
  },
  logoIcon: {fontSize: 34, marginRight: 12},
  title: {
    color: '#F9FAFB',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {color: '#6B7280', fontSize: 12, marginTop: 2},
  content: {flex: 1},
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#111115',
    paddingBottom: 28,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#27272A',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    position: 'relative',
  },
  tabIcon: {fontSize: 22, marginBottom: 4},
  tabLabel: {color: '#6B7280', fontSize: 11, fontWeight: '700'},
  activeTabLabel: {color: '#818CF8'},
  tabIndicator: {
    position: 'absolute',
    top: -10,
    width: 38,
    height: 3,
    backgroundColor: '#818CF8',
    borderRadius: 2,
  },
});

export default App;
