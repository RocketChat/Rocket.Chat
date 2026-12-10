import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import { useState } from "react";
import { Pressable, Text, useColorScheme } from "react-native";

import BottomSheet from "../../helpers/BottomSheet.native";
import { CheckBox } from "../CheckBox";
import type { SelectOption } from "../Select";

export type MultiSelectProps = {
  options: SelectOption[];
  value?: SelectOption[0][];
  onChange: (values: SelectOption[0][]) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  "aria-label"?: string;
};

const { p2 } = typographyTokens.fontScale;
const { radius } = borderTokens;

function MultiSelect({
  options,
  value = [],
  onChange,
  placeholder = "",
  disabled = false,
  error,
  "aria-label": ariaLabel,
}: MultiSelectProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const font = fontTokens[themeKey];
  const stroke = strokeTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const [open, setOpen] = useState(false);
  const summary = options
    .filter(([key]) => value.includes(key))
    .map(([, label]) => label)
    .join(", ");

  const toggle = (key: string) =>
    onChange(
      value.includes(key)
        ? value.filter((current) => current !== key)
        : [...value, key],
    );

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
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: p2.fontSize,
            lineHeight: p2.lineHeight,
            color: summary ? font.titlesLabels : font.annotation,
          }}
        >
          {summary || placeholder}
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
            accessibilityState={{ selected: value.includes(key) }}
            onPress={() => toggle(key)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: stroke.extraLight,
            }}
          >
            <CheckBox
              checked={value.includes(key)}
              onChange={() => toggle(key)}
              aria-label={label}
            />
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
          </Pressable>
        ))}
      </BottomSheet>
    </>
  );
}

export default MultiSelect;
