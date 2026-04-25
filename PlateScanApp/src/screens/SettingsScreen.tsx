/**
 * SettingsScreen — configure backend URL, default state, and show provider status.
 */

import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {plateApi} from '../services/api';
import {Settings} from '../services/storage';
import {HealthResponse} from '../types';
import StatePicker from '../components/StatePicker';

const SettingsScreen: React.FC = () => {
  const [apiUrl, setApiUrl] = useState('');
  const [defaultState, setDefaultState] = useState('CA');
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setApiUrl(await Settings.getApiBaseUrl());
      setDefaultState(await Settings.getDefaultState());
    })();
  }, []);

  const persistUrl = async (url: string) => {
    setApiUrl(url);
    await Settings.setApiBaseUrl(url);
  };

  const persistState = async (code: string) => {
    setDefaultState(code);
    await Settings.setDefaultState(code);
  };

  const testConnection = async () => {
    setTesting(true);
    setError(null);
    setHealth(null);
    try {
      const h = await plateApi.healthCheck();
      setHealth(h);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setTesting(false);
    }
  };

  const resetUrl = () => {
    Alert.alert('Reset backend URL?', `Reset to "${Settings.DEFAULTS.API_BASE_URL}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Reset',
        onPress: () => persistUrl(Settings.DEFAULTS.API_BASE_URL),
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.sectionTitle}>Backend</Text>
      <Text style={styles.sectionHint}>
        URL of the FastAPI server (started by run.py). For the Android emulator
        use <Text style={styles.code}>http://10.0.2.2:8000</Text>. For a physical device, use
        your computer's LAN IP.
      </Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={apiUrl}
          onChangeText={persistUrl}
          placeholder="http://10.0.2.2:8000"
          placeholderTextColor="#6B7280"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TouchableOpacity style={styles.iconBtn} onPress={resetUrl}>
          <Text style={styles.iconBtnText}>↺</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.testBtn, testing && styles.testBtnDisabled]}
        onPress={testConnection}
        disabled={testing}>
        {testing ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.testBtnText}>Test Connection</Text>
        )}
      </TouchableOpacity>

      {health ? (
        <View style={styles.healthBlock}>
          <View style={styles.healthHeader}>
            <View style={styles.okDot} />
            <Text style={styles.healthTitle}>Connected · v{health.version}</Text>
          </View>
          <Text style={styles.providersTitle}>Active providers</Text>
          {Object.entries(health.providers || {}).map(([name, on]) => (
            <View key={name} style={styles.providerRow}>
              <Text style={[styles.providerDot, on ? styles.on : styles.off]}>
                {on ? '●' : '○'}
              </Text>
              <Text style={styles.providerName}>{name.replace(/_/g, ' ')}</Text>
              <Text style={[styles.providerStatus, on ? styles.onText : styles.offText]}>
                {on ? 'enabled' : 'not configured'}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBlock}>
          <Text style={styles.errorTitle}>Can't reach backend</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Text style={styles.errorHint}>
            Make sure run.py is running and the URL above matches.
          </Text>
        </View>
      ) : null}

      <Text style={[styles.sectionTitle, {marginTop: 28}]}>Default Plate State</Text>
      <Text style={styles.sectionHint}>
        Pre-selected when opening the Scan tab. Helps plate-to-VIN accuracy.
      </Text>
      <StatePicker value={defaultState} onChange={persistState} />

      <Text style={[styles.sectionTitle, {marginTop: 28}]}>About</Text>
      <View style={styles.aboutBlock}>
        <Text style={styles.aboutLabel}>App</Text>
        <Text style={styles.aboutValue}>AutoLens v2.0</Text>

        <Text style={[styles.aboutLabel, {marginTop: 10}]}>Detection</Text>
        <Text style={styles.aboutValue}>YOLOv12 (ONNX) + EasyOCR</Text>

        <Text style={[styles.aboutLabel, {marginTop: 10}]}>Vehicle data</Text>
        <Text style={styles.aboutValue}>NHTSA vPIC (free) · CarsXE (optional)</Text>

        <Text style={[styles.aboutLabel, {marginTop: 10}]}>Privacy</Text>
        <Text style={styles.aboutValueSmall}>
          Owner PII is never returned. Protected under the Driver's Privacy
          Protection Act (18 U.S.C. §2721).
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0A0A0F'},
  content: {padding: 20, paddingBottom: 120},
  sectionTitle: {
    color: '#E5E7EB',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  sectionHint: {
    color: '#6B7280',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  code: {fontFamily: 'monospace', color: '#818CF8'},
  inputRow: {flexDirection: 'row', gap: 8, marginBottom: 12},
  input: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#27272A',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#E5E7EB',
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {color: '#9CA3AF', fontSize: 20},
  testBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  testBtnDisabled: {opacity: 0.6},
  testBtnText: {color: '#fff', fontWeight: '800', fontSize: 15},
  healthBlock: {
    backgroundColor: '#052E1A',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#065F46',
    marginTop: 14,
  },
  healthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  okDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10B981',
  },
  healthTitle: {color: '#A7F3D0', fontSize: 14, fontWeight: '700'},
  providersTitle: {
    color: '#6EE7B7',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  providerDot: {fontSize: 14, width: 20},
  on: {color: '#10B981'},
  off: {color: '#6B7280'},
  providerName: {flex: 1, color: '#D1FAE5', fontSize: 13, fontWeight: '600'},
  providerStatus: {fontSize: 11, fontWeight: '700'},
  onText: {color: '#10B981'},
  offText: {color: '#9CA3AF'},
  errorBlock: {
    backgroundColor: '#2E0B0B',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#7F1D1D',
    marginTop: 14,
  },
  errorTitle: {color: '#FCA5A5', fontSize: 14, fontWeight: '700', marginBottom: 4},
  errorText: {color: '#F87171', fontSize: 12, marginBottom: 8},
  errorHint: {color: '#FCA5A5', fontSize: 12, fontStyle: 'italic'},
  aboutBlock: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  aboutLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  aboutValue: {color: '#E5E7EB', fontSize: 14, fontWeight: '600', marginTop: 2},
  aboutValueSmall: {color: '#9CA3AF', fontSize: 12, lineHeight: 16, marginTop: 2},
});

export default SettingsScreen;
