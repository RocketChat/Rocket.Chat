import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import type { ReactNode } from "react";
import {
  Modal as RNModal,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from "react-native";

export type ModalProps = {
  open?: boolean;
  onClose?: () => void;
  children?: ReactNode;
};

const { h4 } = typographyTokens.fontScale;
const { radius } = borderTokens;

function useTokens() {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  return {
    font: fontTokens[themeKey],
    stroke: strokeTokens[themeKey],
    surface: surfaceTokens[themeKey],
  };
}

function Modal({ open = true, onClose, children }: ModalProps) {
  const { surface } = useTokens();
  return (
    <RNModal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          backgroundColor: surface.overlay,
        }}
      >
        <View
          role="dialog"
          aria-modal
          style={{
            width: "100%",
            maxWidth: 480,
            maxHeight: "90%",
            borderRadius: radius.medium,
            backgroundColor: surface.light,
            overflow: "hidden",
          }}
        >
          {children}
        </View>
      </View>
    </RNModal>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalHeader({ children }: { children?: ReactNode }) {
  const { stroke } = useTokens();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 24,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: stroke.extraLight,
      }}
    >
      {children}
    </View>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalContent({ children }: { children?: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 24 }}>{children}</ScrollView>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalFooter({ children }: { children?: ReactNode }) {
  const { stroke } = useTokens();
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 8,
        paddingHorizontal: 24,
        paddingVertical: 16,
        borderTopWidth: 1,
        borderTopColor: stroke.extraLight,
      }}
    >
      {children}
    </View>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalTitle({ children }: { children?: ReactNode }) {
  const { font } = useTokens();
  return (
    <Text
      role="heading"
      style={{
        flex: 1,
        fontSize: h4.fontSize,
        lineHeight: h4.lineHeight,
        fontWeight: "700",
        color: font.titlesLabels,
      }}
    >
      {children}
    </Text>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalClose({ onPress }: { onPress?: () => void }) {
  const { font } = useTokens();
  return (
    <Pressable role="button" aria-label="Close" onPress={onPress} hitSlop={8}>
      <Text
        style={{ fontFamily: "RocketChat", fontSize: 20, color: font.hint }}
      >
        {nameToCharacterMapping.cross}
      </Text>
    </Pressable>
  );
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalHero({ children }: { children?: ReactNode }) {
  return (
    <View
      style={{ alignItems: "center", justifyContent: "center", paddingTop: 24 }}
    >
      {children}
    </View>
  );
}

export default Object.assign(Modal, {
  Header: ModalHeader,
  Content: ModalContent,
  Footer: ModalFooter,
  Title: ModalTitle,
  Close: ModalClose,
  Hero: ModalHero,
  Backdrop: View,
});
