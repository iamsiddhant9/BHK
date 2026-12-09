import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const STAGE_W = 260;
const STAGE_H = 136;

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
  const stageScale = useRef(new Animated.Value(0.94)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineY = useRef(new Animated.Value(8)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const easeOut = Easing.out(Easing.cubic);

    const drawPiece = (
      op: Animated.Value,
      scale: Animated.Value,
      duration: number,
      delay = 0
    ) =>
      Animated.parallel([
        Animated.timing(op, {
          toValue: 1,
          duration: Math.min(140, duration),
          delay,
          easing: easeOut,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration,
          delay,
          easing: easeOut,
          useNativeDriver: true,
        }),
      ]);

    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(stageScale, {
          toValue: 1,
          duration: 1200,
          easing: easeOut,
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.9,
          duration: 950,
          delay: 180,
          easing: easeOut,
          useNativeDriver: true,
        }),
        // 1. Letter 'b' stem & bowl
        drawPiece(bStemOp, bStemScale, 260, 60),
        drawPiece(bBowlOp, bBowlScale, 340, 180),
        // 2. Diagonal bridge & 'h' stem / arch / leg
        drawPiece(hBridgeOp, hBridgeScale, 260, 420),
        drawPiece(hStemOp, hStemScale, 260, 480),
        drawPiece(hArchOp, hArchScale, 240, 600),
        drawPiece(hLegOp, hLegScale, 250, 680),
        // 3. Signature #E8531B house wedge under 'h'
        Animated.parallel([
          Animated.timing(wedgeOp, {
            toValue: 1,
            duration: 240,
            delay: 820,
            easing: easeOut,
            useNativeDriver: true,
          }),
          Animated.timing(wedgeY, {
            toValue: 0,
            duration: 280,
            delay: 820,
            easing: Easing.out(Easing.back(1.4)),
            useNativeDriver: true,
          }),
        ]),
        // 4. Letter 'k' stem & arms
        drawPiece(kStemOp, kStemScale, 250, 900),
        drawPiece(kArmOp, kArmScale, 220, 1020),
        drawPiece(kLegOp, kLegScale, 220, 1100),
      ]),
      // 5. Crossfade assembled vector pieces to crisp final brand mark + tagline
      Animated.parallel([
        Animated.timing(finalLogoOpacity, {
          toValue: 1,
          duration: 280,
          easing: easeOut,
          useNativeDriver: true,
        }),
        Animated.timing(shapesOpacity, {
          toValue: 0,
          duration: 260,
          delay: 80,
          easing: easeOut,
          useNativeDriver: true,
        }),
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: 360,
          delay: 120,
          easing: easeOut,
          useNativeDriver: true,
        }),
        Animated.timing(taglineY, {
          toValue: 0,
          duration: 360,
          delay: 120,
          easing: easeOut,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(480),
      // 6. Netflix-style forward zoom & dissolve into the app
      Animated.parallel([
        Animated.timing(stageScale, {
          toValue: 1.42,
          duration: 460,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 460,
          easing: easeOut,
          useNativeDriver: true,
        }),
      ]),
    ]);

    anim.start(({ finished }) => {
      if (finished) {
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
    taglineOpacity,
    taglineY,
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

        <Animated.Text
          style={[
            styles.tagline,
            { opacity: taglineOpacity, transform: [{ translateY: taglineY }] },
          ]}
        >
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
  tagline: {
    marginTop: 18,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3.4,
    color: 'rgba(255, 255, 255, 0.78)',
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
