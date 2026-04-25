/**
 * Scan Screen - Main scanning functionality
 */

import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  Alert,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  ImagePickerResponse,
  Asset,
} from 'react-native-image-picker';
import {plateApi} from '../services/api';
import {DetectionResponse, PlateDetection} from '../types';

interface ScanScreenProps {
  onScanSaved?: () => void;
}

const ScanScreen: React.FC<ScanScreenProps> = ({onScanSaved}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [detectionResult, setDetectionResult] = useState<DetectionResponse | null>(null);

  useEffect(() => {
    checkConnection();
  }, []);

  const checkConnection = async () => {
    try {
      await plateApi.healthCheck();
      setIsConnected(true);
    } catch (error) {
      setIsConnected(false);
    }
  };

  const handleImageResult = (response: ImagePickerResponse) => {
    if (response.didCancel) return;
    if (response.errorCode) {
      Alert.alert('Error', response.errorMessage || 'Failed to pick image');
      return;
    }

    const asset: Asset | undefined = response.assets?.[0];
    if (asset?.base64 && asset?.uri) {
      setImageUri(asset.uri);
      setImageBase64(asset.base64);
      processImage(asset.base64);
    }
  };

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

  const takePhoto = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) {
      Alert.alert('Permission Denied', 'Camera permission is required.');
      return;
    }

    launchCamera(
      {
        mediaType: 'photo',
        quality: 0.8,
        includeBase64: true,
        maxWidth: 1920,
        maxHeight: 1080,
      },
      handleImageResult,
    );
  };

  const pickFromGallery = () => {
    launchImageLibrary(
      {
        mediaType: 'photo',
        quality: 0.8,
        includeBase64: true,
        maxWidth: 1920,
        maxHeight: 1080,
      },
      handleImageResult,
    );
  };

  const processImage = async (base64: string) => {
    setStatus('processing');
    setDetectionResult(null);

    if (!isConnected) {
      Alert.alert('Server Offline', 'Please check your connection.');
      setStatus('error');
      return;
    }

    try {
      const result = await plateApi.detectPlates(base64);
      setDetectionResult(result);
      setStatus(result.success ? 'success' : 'error');
    } catch (error) {
      setStatus('error');
      Alert.alert('Detection Failed', 'Could not process the image.');
    }
  };

  const savePlate = async (plate: PlateDetection) => {
    try {
      await plateApi.saveScan({
        plate_text: plate.text,
        confidence: plate.confidence,
        image_thumbnail: imageBase64?.substring(0, 1000), // Save small thumbnail
      });
      Alert.alert('✓ Saved', `Plate ${plate.text} saved to history!`);
      onScanSaved?.();
    } catch (error) {
      Alert.alert('Error', 'Failed to save plate.');
    }
  };

  const clearImage = () => {
    setImageUri(null);
    setImageBase64(null);
    setDetectionResult(null);
    setStatus('idle');
  };

  const getConfidenceColor = (confidence: number) => {
    const percent = confidence * 100;
    if (percent >= 80) return '#10B981';
    if (percent >= 60) return '#F59E0B';
    return '#EF4444';
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Status Bar */}
      <View style={styles.statusBar}>
        <View style={[styles.statusDot, isConnected ? styles.online : styles.offline]} />
        <Text style={styles.statusText}>
          {isConnected ? 'Connected' : 'Offline'}
        </Text>
      </View>

      {/* Image Preview */}
      <View style={styles.previewCard}>
        {imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{uri: imageUri}} style={styles.previewImage} resizeMode="cover" />
            {status === 'processing' && (
              <View style={styles.processingOverlay}>
                <ActivityIndicator size="large" color="#818CF8" />
                <Text style={styles.processingText}>Detecting plates...</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderIcon}>🚘</Text>
            <Text style={styles.placeholderTitle}>Scan License Plate</Text>
            <Text style={styles.placeholderSub}>Take a photo or choose from gallery</Text>
          </View>
        )}
      </View>

      {/* Action Buttons */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={[styles.actionBtn, styles.cameraBtn]} onPress={takePhoto}>
          <Text style={styles.actionIcon}>📷</Text>
          <Text style={styles.actionText}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, styles.galleryBtn]} onPress={pickFromGallery}>
          <Text style={styles.actionIcon}>🖼</Text>
          <Text style={styles.actionText}>Gallery</Text>
        </TouchableOpacity>

        {imageUri && (
          <TouchableOpacity style={styles.clearBtn} onPress={clearImage}>
            <Text style={styles.clearIcon}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Results */}
      {detectionResult && (
        <View style={styles.resultsSection}>
          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{detectionResult.plates.length}</Text>
              <Text style={styles.statLabel}>Plates</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{detectionResult.processing_time_ms}ms</Text>
              <Text style={styles.statLabel}>Speed</Text>
            </View>
          </View>

          {/* Plates */}
          {detectionResult.plates.length > 0 ? (
            detectionResult.plates.map((plate, index) => (
              <View key={index} style={styles.plateCard}>
                <View style={styles.plateHeader}>
                  <Text style={styles.plateIndex}>#{index + 1}</Text>
                  <View style={[styles.confidenceBadge, {backgroundColor: getConfidenceColor(plate.confidence)}]}>
                    <Text style={styles.confidenceText}>{Math.round(plate.confidence * 100)}%</Text>
                  </View>
                </View>

                <View style={styles.plateDisplay}>
                  <Text style={styles.plateNumber}>{plate.text || 'Unable to read'}</Text>
                </View>

                <TouchableOpacity style={styles.saveBtn} onPress={() => savePlate(plate)}>
                  <Text style={styles.saveBtnText}>💾 Save to History</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <View style={styles.noPlates}>
              <Text style={styles.noPlatesIcon}>🔍</Text>
              <Text style={styles.noPlatesText}>No plates detected</Text>
              <Text style={styles.noPlatesSub}>Try a clearer image</Text>
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  online: {
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  offline: {
    backgroundColor: '#EF4444',
  },
  statusText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  previewCard: {
    height: 300,
    backgroundColor: '#18181B',
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  imageContainer: {
    flex: 1,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 10, 15, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingText: {
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  placeholderTitle: {
    color: '#E5E7EB',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  placeholderSub: {
    color: '#6B7280',
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
  },
  cameraBtn: {
    backgroundColor: '#6366F1',
  },
  galleryBtn: {
    backgroundColor: '#EC4899',
  },
  actionIcon: {
    fontSize: 20,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  clearBtn: {
    width: 56,
    height: 56,
    backgroundColor: '#27272A',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearIcon: {
    color: '#EF4444',
    fontSize: 20,
    fontWeight: '700',
  },
  resultsSection: {
    marginTop: 8,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  statNumber: {
    color: '#818CF8',
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 4,
  },
  statLabel: {
    color: '#6B7280',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  plateCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  plateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  plateIndex: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '600',
  },
  confidenceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  confidenceText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  plateDisplay: {
    backgroundColor: '#FEFCE8',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 3,
    borderColor: '#1E293B',
  },
  plateNumber: {
    color: '#1E293B',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 3,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  saveBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  noPlates: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  noPlatesIcon: {
    fontSize: 48,
    marginBottom: 16,
    opacity: 0.6,
  },
  noPlatesText: {
    color: '#9CA3AF',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  noPlatesSub: {
    color: '#6B7280',
    fontSize: 14,
  },
});

export default ScanScreen;

