import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import type { ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useColorScheme,
} from "react-native";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  children?: ReactNode;
};

const { radius } = borderTokens;

/** The native stand-in for the web overlays: a sheet at the bottom of the screen, dismissed by its backdrop. */
function BottomSheet({ open, onClose, children }: BottomSheetProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const surface = surfaceTokens[themeKey];
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          aria-label="Close"
          onPress={onClose}
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: surface.overlay,
          }}
        />
        <View
          role="dialog"
          aria-modal
          style={{
            maxHeight: "60%",
            borderTopLeftRadius: radius.large,
            borderTopRightRadius: radius.large,
            backgroundColor: surface.light,
            overflow: "hidden",
          }}
        >
          <ScrollView>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default BottomSheet;
