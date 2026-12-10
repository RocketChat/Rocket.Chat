import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import { useEffect, useRef } from "react";
import { Animated, useColorScheme } from "react-native";

import type { SkeletonContract } from "./Skeleton.contract";
import type { CommonAttributes } from "../../types/Attributes.contract";

export type SkeletonProps = CommonAttributes & SkeletonContract;

const parseDimension = (
  value: number | string | undefined,
): number | string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value === "number") return value;
  if (value === "full") return "100%";
  if (value.startsWith("x")) return parseInt(value.slice(1), 10) || undefined;
  if (value.endsWith("px")) return parseInt(value, 10) || undefined;
  return undefined;
};

function Skeleton({ variant = "text", width, height, testID }: SkeletonProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const stroke = strokeTokens[themeKey];
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const opacity = useRef(new Animated.Value(0.1)).current;

  useEffect(() => {
    // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
    const animation = Animated.loop(
      // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
      Animated.sequence([
        // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
        // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
        Animated.timing(opacity, {
          toValue: 0.1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    );
    // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
    animation.start();
    // oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
    return () => animation.stop();
  }, [opacity]);

  const w = parseDimension(width);
  const h = parseDimension(height);
  const isCircle = variant === "circle";
  const isText = variant === "text";
  const fallbackHeight = isCircle ? w : undefined;

  return (
    <Animated.View
      testID={testID}
      style={{
        backgroundColor: stroke.extraDark,
        borderRadius: isCircle ? 9999 : 4,
        opacity,
        width: w ?? (isText ? "100%" : undefined),
        height: h ?? (isText ? 16 : fallbackHeight),
        ...(isText ? { transform: [{ scaleY: 0.6 }] } : {}),
      }}
    />
  );
}

export default Skeleton;
