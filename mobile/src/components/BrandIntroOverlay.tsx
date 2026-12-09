import { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const { height: SCREEN_H } = Dimensions.get('window');

const RIBBON_BARS = [
  { leftPct: '16%' as const, color: '#E8531B', width: 5, delay: 80 },
  { leftPct: '28%' as const, color: '#173A6E', width: 8, delay: 160 },
  { leftPct: '40%' as const, color: '#FF7844', width: 4, delay: 60 },
  { leftPct: '50%' as const, color: '#E8531B', width: 10, delay: 40 },
  { leftPct: '62%' as const, color: '#FFFFFF', width: 3, delay: 140 },
  { leftPct: '74%' as const, color: '#173A6E', width: 7, delay: 180 },
  { leftPct: '85%' as const, color: '#E8531B', width: 5, delay: 100 },
];

export function BrandIntroOverlay({ onFinish }: { onFinish: () => void }) {
  const stageOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.72)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const ribbonScale = useRef(new Animated.Value(0.1)).current;
  const ribbonOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.04,
          duration: 1150,
          easing: Easing.out(Easing.exp),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(ribbonOpacity, {
            toValue: 0.78,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(ribbonOpacity, {
            toValue: 0,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(ribbonScale, {
          toValue: 1.2,
          duration: 1300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(450),
          Animated.timing(taglineOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.delay(350),
      Animated.parallel([
        Animated.timing(logoScale, {
          toValue: 2.8,
          duration: 480,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stageOpacity, {
          toValue: 0,
          duration: 480,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]);

    anim.start(({ finished }) => {
      if (finished) onFinish();
    });

    return () => anim.stop();
  }, [logoOpacity, logoScale, onFinish, ribbonOpacity, ribbonScale, stageOpacity, taglineOpacity]);

  return (
    <Animated.View style={[styles.stage, { opacity: stageOpacity }]}>
      <View style={styles.ribbonsLayer} pointerEvents="none">
        {RIBBON_BARS.map((bar) => (
          <Animated.View
            key={bar.leftPct}
            style={[
              styles.ribbon,
              {
                left: bar.leftPct,
                width: bar.width,
                backgroundColor: bar.color,
                opacity: ribbonOpacity,
                transform: [{ scaleY: ribbonScale }],
              },
            ]}
          />
        ))}
      </View>

      <Animated.View
        style={[
          styles.centerWrap,
          { opacity: logoOpacity, transform: [{ scale: logoScale }] },
        ]}
      >
        <Image
          source={require('../../assets/logo-dark-stage.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="bhk"
        />
        <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
          AB BAAYE HAATH KA KHEL
        </Animated.Text>
      </Animated.View>

      <Pressable style={styles.skipBtn} onPress={onFinish}>
        <Text style={styles.skipText}>Skip →</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: '#070B12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonsLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  ribbon: {
    position: 'absolute',
    top: -SCREEN_H * 0.1,
    height: SCREEN_H * 1.2,
    borderRadius: 99,
  },
  centerWrap: {
    alignItems: 'center',
    gap: 14,
  },
  logo: {
    width: 220,
    height: 114,
  },
  tagline: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3.4,
  },
  skipBtn: {
    position: 'absolute',
    right: 22,
    bottom: 42,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  skipText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontWeight: '600',
  },
});
