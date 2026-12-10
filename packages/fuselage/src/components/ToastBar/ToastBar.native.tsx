import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import statusTokens from "@rocket.chat/fuselage-tokens/dist/status.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import type { ReactNode } from "react";
import { useId } from "react";
import { Pressable, Text, View, useColorScheme } from "react-native";

export type ToastBarProps = {
  variant?: "info" | "success" | "error";
  children?: ReactNode;
  id?: string;
  onClose?: (id: string) => void;
  buttonLabel?: string;
};

const { p2 } = typographyTokens.fontScale;
const { radius } = borderTokens;

const icons = {
  info: nameToCharacterMapping.info,
  success: nameToCharacterMapping["checkmark-circled"],
  error: nameToCharacterMapping["circle-exclamation"],
} as const;

function ToastBar({
  children,
  variant = "info",
  id,
  onClose,
  buttonLabel = "Dismiss alert",
}: ToastBarProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const font = fontTokens[themeKey];
  const status = statusTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const accents = {
    info: status.info,
    success: status.success,
    error: status.danger,
  } as const;
  const uniqueId = useId();
  const accent = accents[variant];

  return (
    <View
      role="alert"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 16,
        borderRadius: radius.medium,
        borderLeftWidth: 4,
        borderLeftColor: accent,
        backgroundColor: surface.dark,
      }}
    >
      <Text style={{ fontFamily: "RocketChat", fontSize: 20, color: accent }}>
        {icons[variant]}
      </Text>
      <Text
        style={{
          flex: 1,
          fontSize: p2.fontSize,
          lineHeight: p2.lineHeight,
          color: font.pureWhite,
        }}
      >
        {children}
      </Text>
      {onClose && (
        <Pressable
          role="button"
          aria-label={buttonLabel}
          hitSlop={8}
          onPress={() => onClose(id || uniqueId)}
        >
          <Text
            style={{
              fontFamily: "RocketChat",
              fontSize: 16,
              color: font.pureWhite,
            }}
          >
            {nameToCharacterMapping.cross}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default ToastBar;
