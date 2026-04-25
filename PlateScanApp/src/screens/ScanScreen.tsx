/**
 * ScanScreen — capture / pick an image, send to /lookup, render VehicleCard.
 */

import React, {useEffect, useState, useCallback} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Asset,
  ImagePickerResponse,
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import {plateApi} from '../services/api';
import {Settings} from '../services/storage';
import {LookupResponse, PlateCandidate, VehicleInfo} from '../types';
import VehicleCard from '../components/VehicleCard';
import StatePicker from '../components/StatePicker';

interface Props {
  onScanSaved?: () => void;
}

const ScanScreen: React.FC<Props> = ({onScanSaved}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [serverInfo, setServerInfo] = useState<Record<string, boolean> | null>(null);
  const [state, setState] = useState('CA');
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResponse | null>(null);

  const loadDefaults = useCallback(async () => {
    setState(await Settings.getDefaultState());
  }, []);

  const checkConnection = useCallback(async () => {
    try {
      const health = await plateApi.healthCheck();
      setIsConnected(true);
      setServerInfo(health.providers || null);
    } catch {
      setIsConnected(false);
      setServerInfo(null);
    }
  }, []);

  useEffect(() => {
    loadDefaults();
    checkConnection();
  }, [loadDefaults, checkConnection]);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  };

  const onImageResult = (response: ImagePickerResponse) => {
    if (response.didCancel) return;
    if (response.errorCode) {
      Alert.alert('Error', response.errorMessage || 'Image picker failed');
      return;
    }
    const asset: Asset | undefined = response.assets?.[0];
    if (asset?.base64 && asset?.uri) {
      setImageUri(asset.uri);
      setImageBase64(asset.base64);
      runLookup(asset.base64);
    }
  };

  const takePhoto = async () => {
    if (!(await requestCameraPermission())) {
      Alert.alert('Permission Denied', 'Camera permission is required.');
      return;
    }
    launchCamera(
      {mediaType: 'photo', quality: 0.85, includeBase64: true, maxWidth: 1920, maxHeight: 1080},
      onImageResult,
    );
  };

  const pickFromGallery = () => {
    launchImageLibrary(
      {mediaType: 'photo', quality: 0.85, includeBase64: true, maxWidth: 1920, maxHeight: 1080},
      onImageResult,
    );
  };

  const runLookup = async (base64: string) => {
    if (!isConnected) {
      Alert.alert(
        'Server Offline',
        'Backend not reachable. Check the URL in Settings and ensure run.py is running.',
      );
      return;
    }
    setStatus('processing');
    setResult(null);
    try {
      const res = await plateApi.lookup({image: base64, state});
      setResult(res);
      setStatus(res.success ? 'success' : 'error');
    } catch (e: any) {
      setStatus('error');
      Alert.alert('Lookup Failed', String(e?.message ?? e));
    }
  };

  const savePlate = async () => {
    if (!result?.plate || !result?.vehicle) return;
    try {
      await plateApi.saveScan({
        plate_text: result.plate.text,
        confidence: result.plate.confidence,
        state,
        vehicle: result.vehicle,
        image_thumbnail: imageBase64?.substring(0, 2000),
      });
      Alert.alert('Saved', `${result.plate.text} added to history.`);
      onScanSaved?.();
    } catch (e: any) {
      Alert.alert('Error', `Could not save: ${String(e?.message ?? e)}`);
    }
  };

  const clearImage = () => {
    setImageUri(null);
    setImageBase64(null);
    setResult(null);
    setStatus('idle');
  };

  const plate: PlateCandidate | null | undefined = result?.plate;
  const vehicle: VehicleInfo | null | undefined = result?.vehicle;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Connectivity + provider status */}
      <View style={styles.statusBar}>
        <View
          style={[styles.statusDot, isConnected ? styles.online : styles.offline]}
        />
        <Text style={styles.statusText}>
          {isConnected ? 'Backend connected' : 'Backend offline'}
        </Text>
        {serverInfo ? (
          <Text style={styles.providerHint}>
            {serverInfo.plate_recognizer
              ? 'Cloud OCR'
              : serverInfo.local_yolo
              ? 'Local YOLO'
              : serverInfo.mock_fallback
              ? 'Mock mode'
              : 'OCR unconfigured'}
          </Text>
        ) : null}
        <TouchableOpacity onPress={checkConnection}>
          <Text style={styles.retryText}>↻</Text>
        </TouchableOpacity>
      </View>

      {/* State picker */}
      <View style={styles.stateRow}>
        <StatePicker value={state} onChange={setState} label="Plate issued in" />
      </View>

      {/* Image preview */}
      <View style={styles.previewCard}>
        {imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{uri: imageUri}} style={styles.previewImage} resizeMode="cover" />
            {status === 'processing' && (
              <View style={styles.processingOverlay}>
                <ActivityIndicator size="large" color="#818CF8" />
                <Text style={styles.processingText}>
                  Running detection + lookup...
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderIcon}>🚘</Text>
            <Text style={styles.placeholderTitle}>Scan a License Plate</Text>
            <Text style={styles.placeholderSub}>
              Take a photo or pick one from your gallery
            </Text>
          </View>
        )}
      </View>

      {/* Action buttons */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.cameraBtn]}
          onPress={takePhoto}
          disabled={status === 'processing'}>
          <Text style={styles.actionIcon}>📷</Text>
          <Text style={styles.actionText}>Camera</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, styles.galleryBtn]}
          onPress={pickFromGallery}
          disabled={status === 'processing'}>
          <Text style={styles.actionIcon}>🖼</Text>
          <Text style={styles.actionText}>Gallery</Text>
        </TouchableOpacity>
        {imageUri && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={clearImage}
            disabled={status === 'processing'}>
            <Text style={styles.clearIcon}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Results */}
      {result && status === 'success' && plate && vehicle ? (
        <View style={styles.resultBlock}>
          <View style={styles.metricsRow}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {result.processing_time_ms.toFixed(0)}ms
              </Text>
              <Text style={styles.metricLabel}>Inference</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {result.candidates.length}
              </Text>
              <Text style={styles.metricLabel}>Candidates</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {plate.source.replace(/_/g, ' ')}
              </Text>
              <Text style={styles.metricLabel}>Provider</Text>
            </View>
          </View>

          <VehicleCard vehicle={vehicle} confidence={plate.confidence} />

          <TouchableOpacity style={styles.saveBtn} onPress={savePlate}>
            <Text style={styles.saveBtnText}>💾 Save to History</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {result && !result.success ? (
        <View style={styles.noResultBlock}>
          <Text style={styles.noResultIcon}>🔍</Text>
          <Text style={styles.noResultTitle}>No plate detected</Text>
          <Text style={styles.noResultSub}>
            {result.message || 'Try a clearer, closer image of the plate.'}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0A0A0F'},
  content: {padding: 20, paddingBottom: 120},
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  statusDot: {width: 10, height: 10, borderRadius: 5},
  online: {
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  offline: {backgroundColor: '#EF4444'},
  statusText: {color: '#D1D5DB', fontSize: 13, fontWeight: '600'},
  providerHint: {
    color: '#818CF8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    backgroundColor: '#1E1B4B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 'auto',
  },
  retryText: {color: '#9CA3AF', fontSize: 20, paddingHorizontal: 6},
  stateRow: {marginBottom: 16},
  previewCard: {
    height: 280,
    backgroundColor: '#18181B',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 16,
  },
  imageContainer: {flex: 1},
  previewImage: {width: '100%', height: '100%'},
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,10,15,0.88)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingText: {color: '#E5E7EB', marginTop: 14, fontWeight: '600'},
  placeholder: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  placeholderIcon: {fontSize: 56, marginBottom: 12},
  placeholderTitle: {
    color: '#E5E7EB',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  placeholderSub: {color: '#6B7280', fontSize: 13},
  actionsRow: {flexDirection: 'row', gap: 12, marginBottom: 24},
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 14,
    gap: 8,
  },
  cameraBtn: {backgroundColor: '#6366F1'},
  galleryBtn: {backgroundColor: '#EC4899'},
  clearBtn: {
    width: 52,
    height: 52,
    backgroundColor: '#27272A',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearIcon: {color: '#EF4444', fontSize: 20, fontWeight: '700'},
  actionIcon: {fontSize: 18},
  actionText: {color: '#fff', fontSize: 15, fontWeight: '700'},
  resultBlock: {marginTop: 4},
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  metric: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  metricValue: {
    color: '#818CF8',
    fontSize: 18,
    fontWeight: '800',
  },
  metricLabel: {
    color: '#6B7280',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnText: {color: '#fff', fontSize: 15, fontWeight: '700'},
  noResultBlock: {
    backgroundColor: '#18181B',
    padding: 36,
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    marginTop: 8,
  },
  noResultIcon: {fontSize: 44, marginBottom: 12, opacity: 0.6},
  noResultTitle: {
    color: '#E5E7EB',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  noResultSub: {color: '#6B7280', fontSize: 13, textAlign: 'center'},
});

export default ScanScreen;
