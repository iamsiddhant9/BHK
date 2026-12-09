import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text } from 'react-native';

const STAGE_W = 290;
const STAGE_H = 55;

let introFinished = false;
const introListeners = new Set<() => void>();

export function isIntroFinished(): boolean {
  return introFinished;
}

export function subscribeIntroFinished(listener: () => void): () => void {
  introListeners.add(listener);
  return () => {
    introListeners.delete(listener);
  };
}

function notifyIntroFinished() {
  if (!introFinished) {
    introFinished = true;
    introListeners.forEach((fn) => fn());
  }
}

export function BrandIntroOverlay({ onFinish }: { onFinish: () => void }) {
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.84)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const glowScale = useRef(new Animated.Value(0.75)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const enterEase = Easing.bezier(0.22, 1, 0.36, 1);
    const exitEase = Easing.bezier(0.4, 0, 0.2, 1);

    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 640,
          easing: enterEase,
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.04,
          duration: 460,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.85,
          duration: 520,
          easing: exitEase,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 500,
          easing: enterEase,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 0,
          duration: 480,
          delay: 600,
          easing: exitEase,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(glowOpacity, {
          toValue: 0.9,
          duration: 720,
          easing: enterEase,
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0,
          duration: 700,
          easing: exitEase,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(glowScale, {
        toValue: 1.45,
        duration: 1500,
        easing: enterEase,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 500,
        delay: 1120,
        easing: exitEase,
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished) {
        notifyIntroFinished();
        onFinish();
      }
    });

    return () => {
      anim.stop();
    };
  }, [glowOpacity, glowScale, logoOpacity, logoScale, onFinish, overlayOpacity]);

  return (
    <Animated.View style={[styles.stage, { opacity: overlayOpacity }]}>
      <Animated.View
        style={[
          styles.glow,
          { opacity: glowOpacity, transform: [{ scale: glowScale }] },
        ]}
      />

      <Animated.View
        style={[
          styles.centerWrap,
          { opacity: logoOpacity, transform: [{ scale: logoScale }] },
        ]}
      >
        <Image
          source={require('../../assets/logo-dark-stage.png')}
          style={styles.logoImage}
          resizeMode="contain"
          accessibilityLabel="findmeflats."
        />
      </Animated.View>

      <Pressable
        style={styles.skipBtn}
        onPress={() => {
          notifyIntroFinished();
          onFinish();
        }}
      >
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
  glow: {
    position: 'absolute',
    width: 320,
    height: 150,
    borderRadius: 999,
    backgroundColor: 'rgba(232, 83, 27, 0.20)',
  },
  centerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: STAGE_W,
    height: STAGE_H,
  },
  skipBtn: {
    position: 'absolute',
    bottom: 42,
    right: 24,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  skipText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
});
