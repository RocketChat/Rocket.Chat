import buttonTokens from "@rocket.chat/fuselage-tokens/dist/button.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import {
  styled,
  Text as TamaguiText,
  View as TamaguiView,
} from "@tamagui/core";
import { useState } from "react";
import { Pressable, Text, useColorScheme } from "react-native";

import type { CheckBoxContract } from "./CheckBox.contract";
import { CheckBoxFakeFrame } from "./CheckBox.frames";
import type { ChangeEvents } from "../../types/Attributes.contract";

export type CheckBoxProps = CheckBoxContract & ChangeEvents<boolean>;

const IndeterminateBar = styled(TamaguiView, {
  width: 10,
  height: 2,
  borderRadius: 1,
});

const CheckIcon = styled(TamaguiText, {
  fontFamily: "RocketChat",
  fontSize: 12,
});

const checkBoxColors = (
  themeKey: "light" | "dark",
  active: boolean,
  disabled: boolean,
) => {
  const button = buttonTokens[themeKey];
  const stroke = strokeTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const primary = disabled
    ? button.backgroundPrimaryDisabled
    : button.backgroundPrimaryDefault;
  const inactiveBorder = disabled ? stroke.light : stroke.dark;
  const inactiveBackground = disabled
    ? button.backgroundSecondaryDisabled
    : surface.light;
  return {
    border: active ? primary : inactiveBorder,
    background: active ? primary : inactiveBackground,
    mark: disabled ? button.fontOnPrimaryDisabled : button.fontOnPrimary,
  };
};

function CheckBox({
  checked,
  defaultChecked = false,
  disabled = false,
  indeterminate = false,
  onChange,
  labelChildren,
  testID,
  ref,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-hidden": ariaHidden,
}: CheckBoxProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const [uncontrolledChecked, setUncontrolledChecked] =
    useState(defaultChecked);
  const isChecked = checked ?? uncontrolledChecked;
  const colors = checkBoxColors(themeKey, isChecked || indeterminate, disabled);

  return (
    <Pressable
      ref={ref}
      role="checkbox"
      accessibilityState={{
        checked: indeterminate ? "mixed" : isChecked,
        disabled,
      }}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-hidden={ariaHidden}
      disabled={disabled}
      testID={testID}
      style={{ flexDirection: "row", alignItems: "center" }}
      onPress={() => {
        const next = !isChecked;
        if (checked === undefined) {
          setUncontrolledChecked(next);
        }
        onChange?.(next);
      }}
    >
      {typeof labelChildren === "string" ||
      typeof labelChildren === "number" ? (
        <Text>{labelChildren}</Text>
      ) : (
        labelChildren
      )}
      <CheckBoxFakeFrame
        borderColor={colors.border}
        backgroundColor={colors.background}
      >
        {indeterminate && <IndeterminateBar backgroundColor={colors.mark} />}
        {!indeterminate && isChecked && (
          <CheckIcon color={colors.mark}>
            {nameToCharacterMapping.check}
          </CheckIcon>
        )}
      </CheckBoxFakeFrame>
    </Pressable>
  );
}

export default CheckBox;
