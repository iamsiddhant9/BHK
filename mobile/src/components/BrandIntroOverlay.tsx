import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const STAGE_W = 310;
const STAGE_H = 59;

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
  // Geometric strokes forming "findmeflats." left-to-right across 310x59
  const findBarScale = useRef(new Animated.Value(0)).current;
  const findBarOp = useRef(new Animated.Value(0)).current;

  const dBowlScale = useRef(new Animated.Value(0.35)).current;
  const dBowlOp = useRef(new Animated.Value(0)).current;

  const bridgeScale = useRef(new Animated.Value(0)).current;
  const bridgeOp = useRef(new Animated.Value(0)).current;

  const wedgeY = useRef(new Animated.Value(10)).current;
  const wedgeOp = useRef(new Animated.Value(0)).current;

  const mArchScale = useRef(new Animated.Value(0.45)).current;
  const mArchOp = useRef(new Animated.Value(0)).current;

  const flatsScale = useRef(new Animated.Value(0)).current;
  const flatsOp = useRef(new Animated.Value(0)).current;

  const dotScale = useRef(new Animated.Value(0)).current;
  const dotOp = useRef(new Animated.Value(0)).current;

  const shapesOpacity = useRef(new Animated.Value(1)).current;
  const finalLogoOpacity = useRef(new Animated.Value(0)).current;
  const stageScale = useRef(new Animated.Value(0.92)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const strokeEase = Easing.bezier(0.16, 1, 0.3, 1);
    const fluidEase = Easing.bezier(0.22, 1, 0.36, 1);
    const dissolveEase = Easing.bezier(0.4, 0, 0.2, 1);

    const drawPiece = (
      op: Animated.Value,
      scale: Animated.Value,
      duration: number,
      delay = 0
    ) =>
      Animated.parallel([
        Animated.timing(op, {
          toValue: 1,
          duration: Math.min(180, duration),
          delay,
          easing: fluidEase,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration,
          delay,
          easing: strokeEase,
          useNativeDriver: true,
        }),
      ]);

    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(stageScale, {
          toValue: 1,
          duration: 1480,
          easing: fluidEase,
          useNativeDriver: true,
        }),
        Animated.timing(stageScale, {
          toValue: 1.85,
          duration: 560,
          easing: dissolveEase,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(glowOpacity, {
          toValue: 0.88,
          duration: 920,
          delay: 120,
          easing: fluidEase,
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.25,
          duration: 780,
          easing: dissolveEase,
          useNativeDriver: true,
        }),
      ]),
      // Overlapping sweeps assembling "findmeflats."
      drawPiece(findBarOp, findBarScale, 320, 40),
      drawPiece(dBowlOp, dBowlScale, 320, 180),
      drawPiece(bridgeOp, bridgeScale, 280, 340),
      Animated.parallel([
        Animated.timing(wedgeOp, {
          toValue: 1,
          duration: 280,
          delay: 460,
          easing: fluidEase,
          useNativeDriver: true,
        }),
        Animated.timing(wedgeY, {
          toValue: 0,
          duration: 320,
          delay: 460,
          easing: strokeEase,
          useNativeDriver: true,
        }),
      ]),
      drawPiece(mArchOp, mArchScale, 300, 560),
      drawPiece(flatsOp, flatsScale, 380, 720),
      drawPiece(dotOp, dotScale, 260, 940),
      // Smooth crossfade to crisp pixel-aligned findmeflats. wordmark
      Animated.timing(finalLogoOpacity, {
        toValue: 1,
        duration: 440,
        delay: 1060,
        easing: fluidEase,
        useNativeDriver: true,
      }),
      Animated.timing(shapesOpacity, {
        toValue: 0,
        duration: 380,
        delay: 1140,
        easing: fluidEase,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 540,
        delay: 1480,
        easing: dissolveEase,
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
  }, [
    bridgeOp,
    bridgeScale,
    dBowlOp,
    dBowlScale,
    dotOp,
    dotScale,
    finalLogoOpacity,
    findBarOp,
    findBarScale,
    flatsOp,
    flatsScale,
    glowOpacity,
    mArchOp,
    mArchScale,
    onFinish,
    overlayOpacity,
    shapesOpacity,
    stageScale,
    wedgeOp,
    wedgeY,
  ]);

  return (
    <Animated.View style={[styles.stage, { opacity: overlayOpacity }]}>
      <Animated.View style={[styles.glow, { opacity: glowOpacity }]} />

      <Animated.View style={[styles.centerWrap, { transform: [{ scale: stageScale }] }]}>
        <View style={styles.logoFrame}>
          {/* Animated geometric letterforms assembling findmeflats. */}
          <Animated.View style={[styles.vectorLayer, { opacity: shapesOpacity }]}>
            {/* Left f-i-n baseline & stems */}
            <Animated.View
              style={[
                styles.findLeftBar,
                { opacity: findBarOp, transform: [{ scaleX: findBarScale }] },
              ]}
            />
            {/* d circular bowl */}
            <Animated.View
              style={[
                styles.dBowl,
                { opacity: dBowlOp, transform: [{ scale: dBowlScale }] },
              ]}
            />
            {/* Signature d -> m diagonal bridge */}
            <Animated.View
              style={[
                styles.dmBridge,
                {
                  opacity: bridgeOp,
                  transform: [{ rotate: '-44deg' }, { scaleX: bridgeScale }],
                },
              ]}
            />
            {/* Signature burnt-orange house wedge */}
            <Animated.View
              style={[
                styles.orangeWedgeWrap,
                { opacity: wedgeOp, transform: [{ translateY: wedgeY }] },
              ]}
            >
              <View style={styles.orangeWedgeBase} />
              <View style={styles.orangeWedgeRoofCut} />
            </Animated.View>
            {/* m twin arches */}
            <Animated.View
              style={[
                styles.mArch,
                { opacity: mArchOp, transform: [{ scale: mArchScale }] },
              ]}
            />
            {/* e-f-l-a-t-s sweeping span */}
            <Animated.View
              style={[
                styles.flatsRightSpan,
                { opacity: flatsOp, transform: [{ scaleX: flatsScale }] },
              ]}
            />
            {/* Signature #E8531B trailing period */}
            <Animated.View
              style={[
                styles.orangeDot,
                { opacity: dotOp, transform: [{ scale: dotScale }] },
              ]}
            />
          </Animated.View>

          {/* Pixel-crisp final findmeflats. wordmark */}
          <Animated.View style={[styles.finalLayer, { opacity: finalLogoOpacity }]}>
            <Image
              source={require('../../assets/logo-dark-stage.png')}
              style={styles.finalLogoImage}
              resizeMode="contain"
            />
          </Animated.View>
        </View>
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
    width: 340,
    height: 150,
    borderRadius: 999,
    backgroundColor: 'rgba(232, 83, 27, 0.22)',
  },
  centerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFrame: {
    width: STAGE_W,
    height: STAGE_H,
    position: 'relative',
  },
  vectorLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  finalLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finalLogoImage: {
    width: STAGE_W,
    height: STAGE_H,
  },
  findLeftBar: {
    position: 'absolute',
    left: 10,
    top: 25,
    width: 58,
    height: 24,
    borderRadius: 6,
    borderWidth: 5,
    borderColor: '#FFFFFF',
  },
  dBowl: {
    position: 'absolute',
    left: 72,
    top: 24,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 6,
    borderColor: '#FFFFFF',
  },
  dmBridge: {
    position: 'absolute',
    left: 93,
    top: 34,
    width: 24,
    height: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
  },
  orangeWedgeWrap: {
    position: 'absolute',
    left: 104,
    top: 36,
    width: 9,
    height: 15,
    overflow: 'hidden',
  },
  orangeWedgeBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 15,
    backgroundColor: '#E8531B',
    borderRadius: 1,
  },
  orangeWedgeRoofCut: {
    position: 'absolute',
    left: -3,
    top: -6,
    width: 12,
    height: 10,
    backgroundColor: '#070B12',
    transform: [{ rotate: '-40deg' }],
  },
  mArch: {
    position: 'absolute',
    left: 112,
    top: 24,
    width: 34,
    height: 26,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderTopWidth: 6,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderColor: '#FFFFFF',
  },
  flatsRightSpan: {
    position: 'absolute',
    left: 154,
    top: 25,
    width: 134,
    height: 24,
    borderRadius: 6,
    borderWidth: 5,
    borderColor: '#FFFFFF',
  },
  orangeDot: {
    position: 'absolute',
    left: 294,
    top: 41,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E8531B',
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
