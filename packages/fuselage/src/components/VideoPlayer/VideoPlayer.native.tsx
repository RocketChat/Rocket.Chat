import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import buttonTokens from "@rocket.chat/fuselage-tokens/dist/button.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useRef } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useColorScheme,
} from "react-native";

export type VideoPlayerProps = {
  src: string;
  playLabel?: string;
  pauseLabel?: string;
  fullScreenLabel?: string;
  loadingLabel?: string;
  errorLabel?: string;
};

const { c1 } = typographyTokens.fontScale;
const { radius } = borderTokens;

const scrim = "rgba(0, 0, 0, 0.6)";

function VideoPlayer({
  src,
  playLabel = "Play",
  pauseLabel = "Pause",
  fullScreenLabel = "Full screen",
  loadingLabel = "Loading",
  errorLabel = "Video could not be loaded",
}: VideoPlayerProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const btn = buttonTokens[themeKey];
  const font = fontTokens[themeKey];
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const player = useVideoPlayer(src);
  const viewRef = useRef<VideoView>(null);
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });

  const controlStyle = {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: scrim,
  } as const;

  return (
    <View
      style={{
        aspectRatio: 16 / 9,
        width: "100%",
        borderRadius: radius.medium,
        overflow: "hidden",
        backgroundColor: "#000",
      }}
    >
      <VideoView
        ref={viewRef}
        player={player}
        nativeControls={false}
        allowsFullscreen
        contentFit="contain"
        style={{ flex: 1 }}
      />
      {status === "error" ? (
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            role="alert"
            style={{
              fontSize: c1.fontSize,
              lineHeight: c1.lineHeight,
              color: font.pureWhite,
            }}
          >
            {errorLabel}
          </Text>
        </View>
      ) : (
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {status === "loading" ? (
            <ActivityIndicator
              aria-label={loadingLabel}
              color={btn.fontOnPrimary}
            />
          ) : (
            <Pressable
              role="button"
              aria-label={isPlaying ? pauseLabel : playLabel}
              // oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
              onPress={() => (isPlaying ? player.pause() : player.play())}
              style={{ ...controlStyle, width: 48, height: 48 }}
            >
              <Text
                style={{
                  fontFamily: "RocketChat",
                  fontSize: 24,
                  color: btn.fontOnPrimary,
                }}
              >
                {isPlaying
                  ? nameToCharacterMapping.pause
                  : nameToCharacterMapping.play}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {status === "readyToPlay" && (
        <Pressable
          role="button"
          aria-label={fullScreenLabel}
          // oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
          onPress={() => viewRef.current?.enterFullscreen()}
          style={{ ...controlStyle, position: "absolute", right: 8, bottom: 8 }}
        >
          <Text
            style={{
              fontFamily: "RocketChat",
              fontSize: 16,
              color: btn.fontOnPrimary,
            }}
          >
            {nameToCharacterMapping["arrow-expand"]}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default VideoPlayer;
