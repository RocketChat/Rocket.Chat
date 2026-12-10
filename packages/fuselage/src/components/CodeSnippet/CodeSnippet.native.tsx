import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import type { ReactNode } from "react";
import { Platform, Text, View, useColorScheme } from "react-native";

import type { CodeSnippetContract } from "./CodeSnippet.contract";
import { Button } from "../Button";

export type CodeSnippetProps = CodeSnippetContract & {
  children?: ReactNode;
  onPress?: () => void;
  testID?: string;
};

function CodeSnippet({
  children,
  onPress,
  buttonText = "Copy",
  buttonDisabled = false,
  testID,
}: CodeSnippetProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const font = fontTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 60,
        width: "100%",
        padding: 16,
        borderRadius: 4,
        backgroundColor: surface.neutral,
      }}
    >
      <Text
        style={{
          flex: 1,
          fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
          fontSize: 14,
          color: font.default,
          marginRight: 8,
        }}
      >
        {children}
      </Text>
      {onPress && (
        <Button
          size="small"
          variant="primary"
          onPress={onPress}
          disabled={buttonDisabled}
        >
          {buttonText}
        </Button>
      )}
    </View>
  );
}

export default CodeSnippet;
