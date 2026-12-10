import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import buttonTokens from "@rocket.chat/fuselage-tokens/dist/button.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import nameToCharacterMapping from "@rocket.chat/icons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useColorScheme,
} from "react-native";

import { formatMediaTime } from "../../helpers/formatMediaTime";

export type AudioPlayerProps = {
  src: string;
  headers?: Record<string, string>;
};

const { c1 } = typographyTokens.fontScale;
const { radius } = borderTokens;

const LOAD_TIMEOUT_MS = 15000;

function AudioPlayer({ src, headers }: AudioPlayerProps) {
  const scheme = useColorScheme();
  const themeKey = scheme === "dark" ? "dark" : "light";
  const btn = buttonTokens[themeKey];
  const font = fontTokens[themeKey];
  const stroke = strokeTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const source = headers ? { uri: src, headers } : src;
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const player = useAudioPlayer(source);
  // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
  const status = useAudioPlayerStatus(player);
  const [width, setWidth] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  // expo-audio reports no load error in its status, so a source that never loads is the failure signal
  useEffect(() => {
    setTimedOut(false);
    const timer = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [src]);

  const failed = timedOut && !status.isLoaded;
  const loading = !status.isLoaded && !failed;
  const ratio =
    status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  const toggle = () => {
    if (status.playing) {
      // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
      player.pause();
      return;
    }
    if (status.didJustFinish) {
      // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
      player.seekTo(0);
    }
    // oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
    player.play();
  };

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 8,
        borderWidth: 1,
        borderColor: stroke.extraLight,
        borderRadius: radius.medium,
        backgroundColor: surface.light,
      }}
    >
      <Pressable
        role="button"
        aria-label={status.playing ? "Pause" : "Play"}
        disabled={!status.isLoaded}
        onPress={toggle}
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.full,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: status.isLoaded
            ? btn.backgroundPrimaryDefault
            : btn.backgroundPrimaryDisabled,
        }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={btn.fontOnPrimary} />
        ) : (
          <Text
            style={{
              fontFamily: "RocketChat",
              fontSize: 16,
              color: btn.fontOnPrimary,
            }}
          >
            {status.playing
              ? nameToCharacterMapping.pause
              : nameToCharacterMapping.play}
          </Text>
        )}
      </Pressable>
      {failed ? (
        <Text
          role="alert"
          style={{
            flex: 1,
            fontSize: c1.fontSize,
            lineHeight: c1.lineHeight,
            color: font.danger,
          }}
        >
          Audio could not be loaded
        </Text>
      ) : (
        <>
          <Pressable
            role="progressbar"
            aria-valuenow={Math.round(ratio * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            disabled={!status.isLoaded}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            // oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
            onPress={(event) =>
              width > 0 &&
              player.seekTo(
                (event.nativeEvent.locationX / width) * status.duration,
              )
            }
            style={{ flex: 1, height: 24, justifyContent: "center" }}
          >
            <View
              style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: stroke.light,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${ratio * 100}%`,
                  height: 4,
                  backgroundColor: btn.backgroundPrimaryDefault,
                }}
              />
            </View>
          </Pressable>
          <Text
            style={{
              fontSize: c1.fontSize,
              lineHeight: c1.lineHeight,
              color: font.hint,
            }}
          >
            {formatMediaTime(status.currentTime)} /{" "}
            {formatMediaTime(status.duration)}
          </Text>
        </>
      )}
    </View>
  );
}

export default AudioPlayer;
