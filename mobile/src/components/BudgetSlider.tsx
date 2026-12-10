import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { formatINR } from '../api/properties';
import { bhkColors } from '../theme/tokens';

const MIN_BUDGET = 2000;
const MAX_BUDGET = 100000;
const STEP = 1000;

interface BudgetSliderProps {
  value: number | null;
  onChange: (nextMaxRent: number | null) => void;
  compact?: boolean;
}

/** Smooth touch-draggable ₹2,000–₹1,00,000 budget slider (null = Any up to ₹1L). */
export function BudgetSlider({ value, onChange, compact = false }: BudgetSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const startRatioRef = useRef(1);

  const numericValue = value === null ? MAX_BUDGET : Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, value));
  const ratio = (numericValue - MIN_BUDGET) / (MAX_BUDGET - MIN_BUDGET);

  const commitRatio = (nextRatio: number) => {
    const clamped = Math.max(0, Math.min(1, nextRatio));
    const raw = MIN_BUDGET + clamped * (MAX_BUDGET - MIN_BUDGET);
    const stepped = Math.round(raw / STEP) * STEP;
    onChange(stepped >= MAX_BUDGET ? null : stepped);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const w = trackWidthRef.current;
          if (w <= 0) return;
          const x = evt.nativeEvent.locationX;
          const nextRatio = Math.max(0, Math.min(1, x / w));
          startRatioRef.current = nextRatio;
          commitRatio(nextRatio);
        },
        onPanResponderMove: (_evt, gestureState) => {
          const w = trackWidthRef.current;
          if (w <= 0) return;
          commitRatio(startRatioRef.current + gestureState.dx / w);
        },
      }),
    [onChange]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
  };

  const thumbLeft = trackWidth > 0 ? Math.max(0, Math.min(trackWidth - 20, ratio * trackWidth - 10)) : 0;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>Budget range</Text>
        <Text style={styles.valueText}>
          {value !== null && value < MAX_BUDGET
            ? `Up to ${formatINR(value)}/mo`
            : 'Any (₹2k – ₹1L)'}
        </Text>
      </View>

      <View
        style={styles.touchArea}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel="Monthly rent budget slider from 2000 to 100000"
      >
        <View style={styles.trackBg}>
          <View style={[styles.trackFill, { width: `${Math.round(ratio * 100)}%` }]} />
        </View>
        <View style={[styles.thumb, { left: thumbLeft }]} pointerEvents="none" />
      </View>

      <View style={styles.boundsRow}>
        <Text style={styles.boundText}>₹2,000</Text>
        <Text style={styles.boundText}>₹1,00,000</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: bhkColors.surfaceCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  wrapCompact: {
    paddingVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: bhkColors.textSecondary,
  },
  valueText: {
    fontSize: 12,
    fontWeight: '700',
    color: bhkColors.primary,
  },
  touchArea: {
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 5,
    borderRadius: 999,
    backgroundColor: bhkColors.border,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    backgroundColor: bhkColors.primary,
    borderRadius: 999,
  },
  thumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: bhkColors.primary,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  boundsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  boundText: {
    fontSize: 10,
    color: bhkColors.textSecondary,
    fontWeight: '600',
  },
});
