import buttonTokens from "@rocket.chat/fuselage-tokens/dist/button.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import { styled, View as TamaguiView } from "@tamagui/core";
import { useState } from "react";
import { Pressable, Text, useColorScheme } from "react-native";

import type { RadioButtonContract } from "./RadioButton.contract";
import type { ChangeEvents } from "../../types/Attributes.contract";

export type RadioButtonProps = RadioButtonContract & ChangeEvents<boolean>;

const RadioCircle = styled(TamaguiView, {
  width: 20,
  height: 20,
  borderRadius: 10,
  borderWidth: 1,
  alignItems: "center",
  justifyContent: "center",
});

const RadioDot = styled(TamaguiView, {
  width: 10,
  height: 10,
  borderRadius: 5,
});

const radioColors = (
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
  return {
    border: active ? primary : inactiveBorder,
    background: disabled ? surface.disabled : surface.light,
    dot: primary,
  };
};

function RadioButton({
  checked,
  defaultChecked = false,
  disabled = false,
  onChange,
  labelChildren,
  testID,
  ref,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-hidden": ariaHidden,
}: RadioButtonProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const [uncontrolledChecked, setUncontrolledChecked] =
    useState(defaultChecked);
  const isChecked = checked ?? uncontrolledChecked;
  const colors = radioColors(themeKey, isChecked, disabled);

  return (
    <Pressable
      ref={ref}
      role="radio"
      accessibilityState={{ checked: isChecked, disabled }}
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
      <RadioCircle
        borderColor={colors.border}
        backgroundColor={colors.background}
      >
        {isChecked && <RadioDot backgroundColor={colors.dot} />}
      </RadioCircle>
    </Pressable>
  );
}

export default RadioButton;
