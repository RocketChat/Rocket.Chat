import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import { useState } from "react";
import { Pressable, Text, useColorScheme } from "react-native";

import type { SelectOption } from "./SelectLegacy";
import BottomSheet from "../../helpers/BottomSheet.native";

export type SelectProps = {
  options: SelectOption[];
  value?: string | null;
  defaultSelectedKey?: string;
  onChange?: (key: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  "aria-label"?: string;
};

const { p2 } = typographyTokens.fontScale;
const { radius } = borderTokens;

function Select({
  options,
  value,
  defaultSelectedKey,
  onChange,
  placeholder = "",
  disabled = false,
  error,
  "aria-label": ariaLabel,
}: SelectProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const font = fontTokens[themeKey];
  const stroke = strokeTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const [open, setOpen] = useState(false);
  const [uncontrolled, setUncontrolled] = useState<string | undefined>(
    defaultSelectedKey,
  );
  const selectedKey = value === undefined ? uncontrolled : value;
  const selected = options.find(([key]) => key === selectedKey);

  return (
    <>
      <Pressable
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-invalid={Boolean(error)}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 1,
          borderRadius: radius.medium,
          borderColor: error ? font.danger : stroke.light,
          backgroundColor: disabled ? surface.disabled : surface.light,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: p2.fontSize,
            lineHeight: p2.lineHeight,
            color: selected ? font.titlesLabels : font.annotation,
          }}
        >
          {selected ? selected[1] : placeholder}
        </Text>
        <Text
          style={{ fontFamily: "RocketChat", fontSize: 16, color: font.hint }}
        >
          {nameToCharacterMapping["chevron-down"]}
        </Text>
      </Pressable>
      <BottomSheet open={open} onClose={() => setOpen(false)}>
        {options.map(([key, label]) => (
          <Pressable
            key={key}
            role="option"
            accessibilityState={{ selected: key === selectedKey }}
            onPress={() => {
              setUncontrolled(key);
              onChange?.(key);
              setOpen(false);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: stroke.extraLight,
              backgroundColor:
                key === selectedKey ? surface.selected : surface.light,
            }}
          >
            <Text
              style={{
                flex: 1,
                fontSize: p2.fontSize,
                lineHeight: p2.lineHeight,
                color: font.titlesLabels,
              }}
            >
              {label}
            </Text>
            {key === selectedKey && (
              <Text
                style={{
                  fontFamily: "RocketChat",
                  fontSize: 16,
                  color: font.info,
                }}
              >
                {nameToCharacterMapping.check}
              </Text>
            )}
          </Pressable>
        ))}
      </BottomSheet>
    </>
  );
}

export default Select;
