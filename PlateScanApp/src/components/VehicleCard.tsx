/**
 * VehicleCard — rich display of a VehicleInfo record.
 * Plate hero, make/model/year, spec grid, recalls, provenance footer.
 */

import React, {useState} from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {VehicleInfo} from '../types';

interface Props {
  vehicle: VehicleInfo;
  confidence?: number;
}

const fmt = (v: string | number | null | undefined): string =>
  v === null || v === undefined || v === '' ? '—' : String(v);

const VehicleCard: React.FC<Props> = ({vehicle, confidence}) => {
  const [recallsOpen, setRecallsOpen] = useState(false);
  const isMock = vehicle.source === 'mock';
  const isUnavailable = vehicle.source === 'unavailable';

  const specs: {label: string; value: string}[] = [
    {label: 'VIN', value: fmt(vehicle.vin)},
    {label: 'Body', value: fmt(vehicle.body_class)},
    {label: 'Trim', value: fmt(vehicle.trim)},
    {label: 'Engine', value: fmt(vehicle.engine)},
    {
      label: 'Displacement',
      value: vehicle.displacement_l ? `${vehicle.displacement_l} L` : '—',
    },
    {label: 'Cylinders', value: fmt(vehicle.engine_cylinders)},
    {label: 'Transmission', value: fmt(vehicle.transmission)},
    {label: 'Drivetrain', value: fmt(vehicle.drive_type)},
    {label: 'Fuel', value: fmt(vehicle.fuel_type)},
    {label: 'Doors', value: fmt(vehicle.doors)},
    {label: 'Color', value: fmt(vehicle.color)},
    {
      label: 'Plant',
      value:
        vehicle.plant_city && vehicle.plant_country
          ? `${vehicle.plant_city}, ${vehicle.plant_country}`
          : fmt(vehicle.plant_country),
    },
  ];

  return (
    <View style={styles.card}>
      {/* Plate hero */}
      <View style={styles.heroRow}>
        <View style={styles.plateBox}>
          <Text style={styles.plateText}>{vehicle.plate}</Text>
          {vehicle.state ? <Text style={styles.plateState}>{vehicle.state}</Text> : null}
        </View>
        {confidence !== undefined ? (
          <View
            style={[
              styles.confidenceBadge,
              {backgroundColor: confidence >= 0.8 ? '#10B981' : confidence >= 0.5 ? '#F59E0B' : '#EF4444'},
            ]}>
            <Text style={styles.confidenceText}>
              {Math.round(confidence * 100)}%
            </Text>
          </View>
        ) : null}
      </View>

      {/* Provenance badge */}
      <View
        style={[
          styles.sourcePill,
          isMock && styles.sourcePillMock,
          isUnavailable && styles.sourcePillUnavail,
        ]}>
        <Text style={styles.sourcePillText}>
          {isMock
            ? 'Demo data — add an API key for real results'
            : isUnavailable
            ? 'No data available'
            : `Source: ${vehicle.source}`}
        </Text>
      </View>

      {/* Year / Make / Model */}
      <View style={styles.headlineBlock}>
        <Text style={styles.yearText}>{fmt(vehicle.year)}</Text>
        <Text style={styles.makeModel}>
          {fmt(vehicle.make)} {fmt(vehicle.model)}
        </Text>
      </View>

      {/* Spec grid */}
      <View style={styles.specGrid}>
        {specs.map(s => (
          <View key={s.label} style={styles.specCell}>
            <Text style={styles.specLabel}>{s.label}</Text>
            <Text style={styles.specValue} numberOfLines={2}>
              {s.value}
            </Text>
          </View>
        ))}
      </View>

      {/* Registration */}
      {vehicle.registration_status ? (
        <View style={styles.regRow}>
          <Text style={styles.regLabel}>Registration</Text>
          <Text style={styles.regValue}>{vehicle.registration_status}</Text>
        </View>
      ) : null}

      {/* Recalls */}
      {vehicle.recalls && vehicle.recalls.length > 0 ? (
        <View style={styles.recallSection}>
          <TouchableOpacity
            style={styles.recallHeader}
            onPress={() => setRecallsOpen(v => !v)}>
            <View style={styles.recallHeaderLeft}>
              <View style={styles.recallBadge}>
                <Text style={styles.recallBadgeText}>
                  {vehicle.recalls.length}
                </Text>
              </View>
              <Text style={styles.recallTitle}>
                NHTSA Recall{vehicle.recalls.length === 1 ? '' : 's'}
              </Text>
            </View>
            <Text style={styles.recallChevron}>{recallsOpen ? '▾' : '▸'}</Text>
          </TouchableOpacity>

          {recallsOpen &&
            vehicle.recalls.map((r, i) => (
              <View key={r.campaign_number || String(i)} style={styles.recallItem}>
                <Text style={styles.recallComponent}>
                  {fmt(r.component)}
                </Text>
                {r.campaign_number ? (
                  <Text style={styles.recallCampaign}>
                    Campaign: {r.campaign_number}
                  </Text>
                ) : null}
                {r.summary ? (
                  <Text style={styles.recallBody}>{r.summary}</Text>
                ) : null}
                {r.consequence ? (
                  <Text style={styles.recallConsequence}>
                    Consequence: {r.consequence}
                  </Text>
                ) : null}
                {r.remedy ? (
                  <Text style={styles.recallRemedy}>
                    Remedy: {r.remedy}
                  </Text>
                ) : null}
              </View>
            ))}
        </View>
      ) : null}

      {/* Disclaimer */}
      <View style={styles.disclaimer}>
        <Text style={styles.disclaimerText}>{vehicle.disclaimer}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 16,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  plateBox: {
    backgroundColor: '#FEFCE8',
    borderWidth: 3,
    borderColor: '#111827',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  plateText: {
    color: '#111827',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 3,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  plateState: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginLeft: 4,
  },
  confidenceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  confidenceText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  sourcePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#1E3A8A',
    marginBottom: 12,
  },
  sourcePillMock: {
    backgroundColor: '#78350F',
  },
  sourcePillUnavail: {
    backgroundColor: '#7F1D1D',
  },
  sourcePillText: {
    color: '#E0F2FE',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  headlineBlock: {
    marginBottom: 16,
  },
  yearText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
  makeModel: {
    color: '#F3F4F6',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: 2,
  },
  specGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
    marginBottom: 8,
  },
  specCell: {
    width: '50%',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  specLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  specValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '500',
    marginTop: 2,
  },
  regRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#27272A',
  },
  regLabel: {
    color: '#6B7280',
    fontSize: 13,
    fontWeight: '600',
  },
  regValue: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
  },
  recallSection: {
    borderTopWidth: 1,
    borderTopColor: '#27272A',
    marginTop: 12,
    paddingTop: 12,
  },
  recallHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  recallHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recallBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 22,
    alignItems: 'center',
  },
  recallBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  recallTitle: {
    color: '#F3F4F6',
    fontSize: 15,
    fontWeight: '700',
  },
  recallChevron: {
    color: '#9CA3AF',
    fontSize: 18,
  },
  recallItem: {
    backgroundColor: '#111113',
    padding: 12,
    borderRadius: 10,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
  },
  recallComponent: {
    color: '#F3F4F6',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  recallCampaign: {
    color: '#9CA3AF',
    fontSize: 11,
    marginBottom: 6,
  },
  recallBody: {
    color: '#D1D5DB',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  recallConsequence: {
    color: '#FCA5A5',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  recallRemedy: {
    color: '#86EFAC',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  disclaimer: {
    borderTopWidth: 1,
    borderTopColor: '#27272A',
    marginTop: 12,
    paddingTop: 10,
  },
  disclaimerText: {
    color: '#6B7280',
    fontSize: 10,
    lineHeight: 14,
    fontStyle: 'italic',
  },
});

export default VehicleCard;
