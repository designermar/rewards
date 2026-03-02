import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextStyle,
  View
} from "react-native";

const SCALE = 1_000_000_000;
const HUNDRED_UNITS = 100 * SCALE;
const DIGIT_HEIGHT = 56;

const RANGE_CONFIG = {
  "1W": { startUnits: 99_999_999_999, stepUnits: 1 },
  "1M": { startUnits: 99_999_999_600, stepUnits: 3 },
  "1Y": { startUnits: 99_999_998_900, stepUnits: 7 },
  YTD: { startUnits: 99_999_999_200, stepUnits: 5 },
  ALL: { startUnits: 99_999_997_500, stepUnits: 11 }
} as const;

const RANGES = Object.keys(RANGE_CONFIG) as Array<keyof typeof RANGE_CONFIG>;
const CONFETTI_COLORS = ["#22D3EE", "#F97316", "#FACC15", "#EC4899", "#8B5CF6", "#22C55E"];

type ConfettiPiece = {
  id: number;
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: number;
  color: string;
  x: Animated.Value;
  y: Animated.Value;
  rotate: Animated.Value;
};

function splitReward(units: number) {
  const whole = Math.floor(units / SCALE);
  const fractionalDigits = whole >= 100 ? 8 : 9;
  const fractional = String(units % SCALE).padStart(9, "0").slice(0, fractionalDigits);
  return {
    whole,
    staticPart: fractional.slice(0, -1),
    lastDigit: Number(fractional.slice(-1))
  };
}

export default function App() {
  const [activeRange, setActiveRange] = useState<keyof typeof RANGE_CONFIG>("1W");
  const [rewardUnits, setRewardUnits] = useState(RANGE_CONFIG["1W"].startUnits);
  const [stepUnits, setStepUnits] = useState(RANGE_CONFIG["1W"].stepUnits);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);

  const tickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentDigitRef = useRef(0);
  const currentIndexRef = useRef(0);
  const spinAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const lastDigitY = useRef(new Animated.Value(0)).current;
  const carryPulse = useRef(new Animated.Value(0)).current;
  const waveValuesRef = useRef<Animated.Value[]>([]);
  const confettiIdRef = useRef(0);

  const { whole, staticPart } = useMemo(() => splitReward(rewardUnits), [rewardUnits]);
  const valuePrefix = `${whole}.`;
  const totalWaveNodes = valuePrefix.length + staticPart.length + 1;

  useEffect(() => {
    waveValuesRef.current = Array.from({ length: totalWaveNodes }, (_, idx) => {
      return waveValuesRef.current[idx] ?? new Animated.Value(0);
    });
  }, [totalWaveNodes]);

  const clearTickTimer = useCallback(() => {
    if (tickTimerRef.current) {
      clearTimeout(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) {
        setPrefersReducedMotion(enabled);
      }
    });

    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      setPrefersReducedMotion(enabled);
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const runWave = useCallback(() => {
    if (prefersReducedMotion) {
      return;
    }

    const animations = waveValuesRef.current.map((value, idx) =>
      Animated.sequence([
        Animated.delay(idx * 60),
        Animated.timing(value, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true
        }),
        Animated.timing(value, {
          toValue: 0,
          duration: 180,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true
        })
      ])
    );

    Animated.parallel(animations).start();
  }, [prefersReducedMotion]);

  const runCarryPulse = useCallback(() => {
    if (prefersReducedMotion) {
      return;
    }

    carryPulse.stopAnimation();
    carryPulse.setValue(0);
    Animated.sequence([
      Animated.timing(carryPulse, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true
      }),
      Animated.timing(carryPulse, {
        toValue: 0,
        duration: 180,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true
      })
    ]).start();
  }, [carryPulse, prefersReducedMotion]);

  const spinToDigit = useCallback(
    (nextDigit: number, animate: boolean) => {
      if (!animate || prefersReducedMotion) {
        currentDigitRef.current = nextDigit;
        currentIndexRef.current = nextDigit % 10;
        lastDigitY.setValue(currentIndexRef.current * DIGIT_HEIGHT * -1);
        return;
      }

      const steps = (nextDigit - currentDigitRef.current + 10) % 10;
      if (steps === 0) {
        return;
      }

      spinAnimRef.current?.stop();
      const startIndex = currentIndexRef.current;
      const endIndex = startIndex + steps;
      const duration = Math.min(620 + steps * 70, 900);

      spinAnimRef.current = Animated.sequence([
        Animated.timing(lastDigitY, {
          toValue: (endIndex * DIGIT_HEIGHT - 9) * -1,
          duration: duration * 0.78,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
          useNativeDriver: true
        }),
        Animated.timing(lastDigitY, {
          toValue: (endIndex * DIGIT_HEIGHT + 2) * -1,
          duration: duration * 0.12,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true
        }),
        Animated.timing(lastDigitY, {
          toValue: endIndex * DIGIT_HEIGHT * -1,
          duration: duration * 0.1,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true
        })
      ]);

      spinAnimRef.current.start(() => {
        currentDigitRef.current = nextDigit;
        currentIndexRef.current = endIndex % 10;
        lastDigitY.setValue(currentIndexRef.current * DIGIT_HEIGHT * -1);
      });
    },
    [lastDigitY, prefersReducedMotion]
  );

  const triggerConfetti = useCallback(() => {
    if (prefersReducedMotion) {
      return;
    }

    const pieces: ConfettiPiece[] = Array.from({ length: 26 }, (_, i) => {
      const id = ++confettiIdRef.current;
      const ribbon = Math.random() > 0.35;
      return {
        id,
        left: 187,
        top: 102 + (-7 + Math.random() * 14),
        width: ribbon ? 6 + Math.random() * 4 : 7 + Math.random() * 5,
        height: ribbon ? 14 + Math.random() * 8 : 7 + Math.random() * 5,
        borderRadius: ribbon ? 999 : 3,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        x: new Animated.Value(0),
        y: new Animated.Value(0),
        rotate: new Animated.Value(-20 + Math.random() * 40)
      };
    });

    setConfetti((prev) => [...prev, ...pieces]);

    pieces.forEach((piece, idx) => {
      const lane = idx / (pieces.length - 1) - 0.5;
      const drift = lane * 115 + (-8 + Math.random() * 16);
      const delay = Math.random() * 1500;
      const duration = 3600 + Math.random() * 2600;

      Animated.parallel([
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(piece.x, {
            toValue: drift * 0.55,
            duration: duration * 0.22,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true
          }),
          Animated.timing(piece.x, {
            toValue: drift * 0.85,
            duration: duration * 0.33,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(piece.x, {
            toValue: drift * 1.1,
            duration: duration * 0.45,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true
          })
        ]),
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(piece.y, {
            toValue: 24,
            duration: duration * 0.2,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true
          }),
          Animated.timing(piece.y, {
            toValue: 170,
            duration: duration * 0.36,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true
          }),
          Animated.timing(piece.y, {
            toValue: 332,
            duration: duration * 0.44,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true
          })
        ]),
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(piece.rotate, {
            toValue: -230 + Math.random() * 460,
            duration,
            easing: Easing.linear,
            useNativeDriver: true
          })
        ])
      ]).start(({ finished }) => {
        if (finished) {
          setConfetti((prev) => prev.filter((p) => p.id !== piece.id));
        }
      });
    });
  }, [prefersReducedMotion]);

  const renderFromUnits = useCallback(
    (units: number, animate: boolean, celebrate: boolean) => {
      const { lastDigit } = splitReward(units);
      const rollover = animate && currentDigitRef.current === 9 && lastDigit === 0;

      if (rollover) {
        runCarryPulse();
        runWave();
      }

      if (celebrate) {
        triggerConfetti();
      }

      spinToDigit(lastDigit, animate);
    },
    [runCarryPulse, runWave, spinToDigit, triggerConfetti]
  );

  const scheduleTick = useCallback(() => {
    clearTickTimer();
    const nextDelay = Math.round(880 + Math.random() * 240);

    tickTimerRef.current = setTimeout(() => {
      setRewardUnits((prev) => {
        const effectiveStep = prev >= HUNDRED_UNITS ? Math.max(stepUnits, 10) : stepUnits;
        const next = prev + effectiveStep;
        const crossedHundred = prev < HUNDRED_UNITS && next >= HUNDRED_UNITS;
        renderFromUnits(next, true, crossedHundred);
        return next;
      });
      scheduleTick();
    }, nextDelay);
  }, [clearTickTimer, renderFromUnits, stepUnits]);

  useEffect(() => {
    renderFromUnits(rewardUnits, false, false);
    scheduleTick();
    return () => clearTickTimer();
  }, [clearTickTimer, renderFromUnits, scheduleTick]);

  const selectRange = useCallback(
    (range: keyof typeof RANGE_CONFIG) => {
      setActiveRange(range);
      setStepUnits(RANGE_CONFIG[range].stepUnits);
      setRewardUnits(RANGE_CONFIG[range].startUnits);
      renderFromUnits(RANGE_CONFIG[range].startUnits, true, false);
      scheduleTick();
    },
    [renderFromUnits, scheduleTick]
  );

  const waveChar = (char: string, index: number, textStyle: TextStyle) => {
    const wave = waveValuesRef.current[index] ?? new Animated.Value(0);
    return (
      <Animated.View key={`${char}-${index}`} style={styles.waveCharWrap}>
        <Text style={textStyle}>{char}</Text>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.waveOverlay,
            {
              opacity: wave.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.28]
              })
            }
          ]}
        />
      </Animated.View>
    );
  };

  const staticChars = Array.from(staticPart);
  const carryIndex = staticChars.length - 1;
  const digitsStack = Array.from({ length: 20 }, (_, i) => i % 10);
  const lastDigitWave = waveValuesRef.current[valuePrefix.length + staticChars.length] ?? new Animated.Value(0);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.frame}>
        <View style={styles.header}>
          <Text style={styles.title}>Rewards</Text>
          <View style={styles.iconButton}>
            <Text style={styles.arrow}>→</Text>
          </View>
        </View>

        <View style={styles.balanceWrap}>
          <View style={styles.balanceRow}>
            <View style={styles.inlineRow}>{Array.from(valuePrefix).map((c, i) => waveChar(c, i, styles.baseChar))}</View>

            <View style={styles.inlineRow}>
              {staticChars.map((c, i) => {
                const idx = valuePrefix.length + i;
                if (i === carryIndex) {
                  return (
                    <Animated.View
                      key={`carry-${idx}`}
                      style={{
                        transform: [
                          {
                            translateY: carryPulse.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, -2]
                            })
                          }
                        ]
                      }}
                    >
                      {waveChar(c, idx, styles.gainChar)}
                    </Animated.View>
                  );
                }
                return waveChar(c, idx, styles.gainChar);
              })}
            </View>

            <Animated.View
              style={[
                styles.lastDigitViewport,
                {
                  transform: [
                    {
                      scale: lastDigitWave.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 1.02]
                      })
                    }
                  ]
                }
              ]}
            >
              <Animated.View style={{ transform: [{ translateY: lastDigitY }] }}>
                {digitsStack.map((digit, i) => (
                  <View key={`d-${i}`} style={styles.digitCell}>
                    <Text style={styles.gainChar}>{digit}</Text>
                  </View>
                ))}
              </Animated.View>
            </Animated.View>
          </View>
        </View>

        <View style={styles.rangeRow}>
          {RANGES.map((range) => {
            const active = range === activeRange;
            return (
              <Pressable key={range} onPress={() => selectRange(range)} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{range}</Text>
              </Pressable>
            );
          })}
        </View>

        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {confetti.map((piece) => (
            <Animated.View
              key={piece.id}
              style={{
                position: "absolute",
                left: piece.left,
                top: piece.top,
                width: piece.width,
                height: piece.height,
                borderRadius: piece.borderRadius,
                backgroundColor: piece.color,
                transform: [
                  { translateX: piece.x },
                  { translateY: piece.y },
                  {
                    rotate: piece.rotate.interpolate({
                      inputRange: [-720, 720],
                      outputRange: ["-720deg", "720deg"]
                    })
                  }
                ]
              }}
            />
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#DCDCDC",
    alignItems: "center",
    justifyContent: "center"
  },
  frame: {
    width: 375,
    height: 260,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 24,
    paddingTop: 24,
    overflow: "hidden"
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  title: {
    color: "#0A0B0D",
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600"
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#EEF0F3",
    alignItems: "center",
    justifyContent: "center"
  },
  arrow: {
    fontSize: 18,
    color: "#0A0B0D"
  },
  balanceWrap: {
    marginTop: 30
  },
  balanceRow: {
    flexDirection: "row",
    alignItems: "center"
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center"
  },
  waveCharWrap: {
    position: "relative",
    justifyContent: "center"
  },
  waveOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#FFFFFF",
    borderRadius: 4
  },
  baseChar: {
    color: "#098551",
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "400"
  },
  gainChar: {
    color: "#65D6A7",
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "400"
  },
  lastDigitViewport: {
    width: 32,
    height: DIGIT_HEIGHT,
    overflow: "hidden",
    marginLeft: 1
  },
  digitCell: {
    height: DIGIT_HEIGHT,
    justifyContent: "center"
  },
  rangeRow: {
    marginTop: 24,
    flexDirection: "row",
    justifyContent: "space-between"
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999
  },
  chipActive: {
    backgroundColor: "#F5FFFB"
  },
  chipText: {
    color: "#5B616E",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600"
  },
  chipTextActive: {
    color: "#098551"
  }
});
