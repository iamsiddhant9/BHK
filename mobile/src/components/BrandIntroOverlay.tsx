import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const STAGE_W = 260;
const STAGE_H = 136;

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
  const bStemScale = useRef(new Animated.Value(0)).current;
  const bStemOp = useRef(new Animated.Value(0)).current;

  const bBowlScale = useRef(new Animated.Value(0.35)).current;
  const bBowlOp = useRef(new Animated.Value(0)).current;

  const hBridgeScale = useRef(new Animated.Value(0)).current;
  const hBridgeOp = useRef(new Animated.Value(0)).current;

  const hStemScale = useRef(new Animated.Value(0)).current;
  const hStemOp = useRef(new Animated.Value(0)).current;

  const hArchOp = useRef(new Animated.Value(0)).current;
  const hArchScale = useRef(new Animated.Value(0.5)).current;

  const hLegScale = useRef(new Animated.Value(0)).current;
  const hLegOp = useRef(new Animated.Value(0)).current;

  const wedgeY = useRef(new Animated.Value(18)).current;
  const wedgeOp = useRef(new Animated.Value(0)).current;

  const kStemScale = useRef(new Animated.Value(0)).current;
  const kStemOp = useRef(new Animated.Value(0)).current;

  const kArmScale = useRef(new Animated.Value(0)).current;
  const kArmOp = useRef(new Animated.Value(0)).current;

  const kLegScale = useRef(new Animated.Value(0)).current;
  const kLegOp = useRef(new Animated.Value(0)).current;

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
      // Continuous fluid camera glide: soft breathe-in immediately flowing into dissolve zoom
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
      // Overlapping calligraphic strokes forming the "bhk" wordmark
      drawPiece(bStemOp, bStemScale, 280, 40),
      drawPiece(bBowlOp, bBowlScale, 360, 150),
      drawPiece(hBridgeOp, hBridgeScale, 280, 340),
      drawPiece(hStemOp, hStemScale, 280, 410),
      drawPiece(hArchOp, hArchScale, 260, 520),
      drawPiece(hLegOp, hLegScale, 260, 610),
      // Signature #E8531B house wedge rising smoothly under 'h'
      Animated.parallel([
        Animated.timing(wedgeOp, {
          toValue: 1,
          duration: 280,
          delay: 720,
          easing: fluidEase,
          useNativeDriver: true,
        }),
        Animated.timing(wedgeY, {
          toValue: 0,
          duration: 340,
          delay: 720,
          easing: strokeEase,
          useNativeDriver: true,
        }),
      ]),
      drawPiece(kStemOp, kStemScale, 260, 820),
      drawPiece(kArmOp, kArmScale, 240, 920),
      drawPiece(kLegOp, kLegScale, 240, 990),
      // Overlapping crossfade into crisp final wordmark with zero dead pause
      Animated.timing(finalLogoOpacity, {
        toValue: 1,
        duration: 420,
        delay: 1080,
        easing: fluidEase,
        useNativeDriver: true,
      }),
      Animated.timing(shapesOpacity, {
        toValue: 0,
        duration: 380,
        delay: 1160,
        easing: fluidEase,
        useNativeDriver: true,
      }),
      // Seamless dissolve synced with camera zoom-out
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
    bBowlOp,
    bBowlScale,
    bStemOp,
    bStemScale,
    finalLogoOpacity,
    glowOpacity,
    hArchOp,
    hArchScale,
    hBridgeOp,
    hBridgeScale,
    hLegOp,
    hLegScale,
    hStemOp,
    hStemScale,
    kArmOp,
    kArmScale,
    kLegOp,
    kLegScale,
    kStemOp,
    kStemScale,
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
          {/* Animated geometric letterforms assembling the bhk logo */}
          <Animated.View style={[styles.vectorLayer, { opacity: shapesOpacity }]}>
            {/* b vertical stem */}
            <Animated.View
              style={[
                styles.bStem,
                { opacity: bStemOp, transform: [{ scaleY: bStemScale }] },
              ]}
            />
            {/* b round bowl */}
            <Animated.View
              style={[
                styles.bBowl,
                { opacity: bBowlOp, transform: [{ scale: bBowlScale }] },
              ]}
            />
            {/* b -> h diagonal sweeping bridge */}
            <Animated.View
              style={[
                styles.hBridge,
                {
                  opacity: hBridgeOp,
                  transform: [{ rotate: '-44deg' }, { scaleX: hBridgeScale }],
                },
              ]}
            />
            {/* h upper stem */}
            <Animated.View
              style={[
                styles.hStem,
                { opacity: hStemOp, transform: [{ scaleY: hStemScale }] },
              ]}
            />
            {/* h shoulder arch */}
            <Animated.View
              style={[
                styles.hArch,
                { opacity: hArchOp, transform: [{ scale: hArchScale }] },
              ]}
            />
            {/* h right leg */}
            <Animated.View
              style={[
                styles.hLeg,
                { opacity: hLegOp, transform: [{ scaleY: hLegScale }] },
              ]}
            />
            {/* Signature burnt-orange house wedge under h */}
            <Animated.View
              style={[
                styles.orangeWedgeWrap,
                { opacity: wedgeOp, transform: [{ translateY: wedgeY }] },
              ]}
            >
              <View style={styles.orangeWedgeBase} />
              <View style={styles.orangeWedgeRoofCut} />
            </Animated.View>
            {/* k vertical stem */}
            <Animated.View
              style={[
                styles.kStem,
                { opacity: kStemOp, transform: [{ scaleY: kStemScale }] },
              ]}
            />
            {/* k upper diagonal arm */}
            <Animated.View
              style={[
                styles.kUpperArm,
                {
                  opacity: kArmOp,
                  transform: [{ rotate: '-40deg' }, { scaleX: kArmScale }],
                },
              ]}
            />
            {/* k lower diagonal leg */}
            <Animated.View
              style={[
                styles.kLowerLeg,
                {
                  opacity: kLegOp,
                  transform: [{ rotate: '56deg' }, { scaleX: kLegScale }],
                },
              ]}
            />
          </Animated.View>

          {/* Pixel-crisp final wordmark crossfade */}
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
    width: 300,
    height: 180,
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
  bStem: {
    position: 'absolute',
    left: 15,
    top: 15,
    width: 18,
    height: 70,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  bBowl: {
    position: 'absolute',
    left: 15,
    top: 44,
    width: 74,
    height: 76,
    borderRadius: 38,
    borderWidth: 18,
    borderColor: '#FFFFFF',
  },
  hBridge: {
    position: 'absolute',
    left: 60,
    top: 84,
    width: 58,
    height: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
  },
  hStem: {
    position: 'absolute',
    left: 97,
    top: 15,
    width: 18,
    height: 58,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  hArch: {
    position: 'absolute',
    left: 97,
    top: 44,
    width: 70,
    height: 46,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    borderTopWidth: 18,
    borderLeftWidth: 18,
    borderRightWidth: 18,
    borderColor: '#FFFFFF',
  },
  hLeg: {
    position: 'absolute',
    left: 149,
    top: 72,
    width: 18,
    height: 47,
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  orangeWedgeWrap: {
    position: 'absolute',
    left: 97,
    top: 88,
    width: 18,
    height: 31,
    overflow: 'hidden',
  },
  orangeWedgeBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 31,
    backgroundColor: '#E8531B',
    borderRadius: 2,
  },
  orangeWedgeRoofCut: {
    position: 'absolute',
    left: -6,
    top: -12,
    width: 22,
    height: 18,
    backgroundColor: '#070B12',
    transform: [{ rotate: '-40deg' }],
  },
  kStem: {
    position: 'absolute',
    left: 176,
    top: 15,
    width: 18,
    height: 104,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  kUpperArm: {
    position: 'absolute',
    left: 181,
    top: 64,
    width: 58,
    height: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  kLowerLeg: {
    position: 'absolute',
    left: 194,
    top: 90,
    width: 50,
    height: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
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
