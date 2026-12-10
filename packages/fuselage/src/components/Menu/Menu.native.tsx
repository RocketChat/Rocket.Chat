import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import { useState } from "react";
import { Pressable, Text, useColorScheme } from "react-native";

import BottomSheet from "../../helpers/BottomSheet.native";

export type MenuOption = {
  label: string;
  action: () => void;
  danger?: boolean;
  disabled?: boolean;
};

export type MenuProps = {
  options: MenuOption[];
  title?: string;
};

const { p2 } = typographyTokens.fontScale;

function Menu({ options, title = "Options" }: MenuProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const font = fontTokens[themeKey];
  const stroke = strokeTokens[themeKey];
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        role="button"
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onPress={() => setOpen(true)}
        style={{
          width: 32,
          height: 32,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{ fontFamily: "RocketChat", fontSize: 20, color: font.hint }}
        >
          {nameToCharacterMapping.kebab}
        </Text>
      </Pressable>
      <BottomSheet open={open} onClose={() => setOpen(false)}>
        {options.map(({ label, action, danger = false, disabled = false }) => (
          <Pressable
            key={label}
            role="menuitem"
            disabled={disabled}
            onPress={() => {
              setOpen(false);
              action();
            }}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: stroke.extraLight,
              opacity: disabled ? 0.5 : 1,
            }}
          >
            <Text
              style={{
                fontSize: p2.fontSize,
                lineHeight: p2.lineHeight,
                color: danger ? font.danger : font.titlesLabels,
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

export default Menu;
