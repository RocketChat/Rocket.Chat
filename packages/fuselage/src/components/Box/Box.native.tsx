import borderTokens from "@rocket.chat/fuselage-tokens/dist/border.json";
import fontTokens from "@rocket.chat/fuselage-tokens/dist/font.json";
import statusTokens from "@rocket.chat/fuselage-tokens/dist/status.json";
import strokeTokens from "@rocket.chat/fuselage-tokens/dist/stroke.json";
import surfaceTokens from "@rocket.chat/fuselage-tokens/dist/surface.json";
import typographyTokens from "@rocket.chat/fuselage-tokens/dist/typography.json";
import type { ElementType, ReactNode } from "react";
import {
  Image,
  Linking,
  Pressable,
  TextInput,
  View,
  Text,
  useColorScheme,
  type ViewStyle,
  type TextStyle,
  type StyleProp,
} from "react-native";

const { fontScale: scales } = typographyTokens;
const { radius } = borderTokens;

const textElements: ReadonlySet<string> = new Set([
  "span",
  "em",
  "strong",
  "label",
  "b",
  "i",
  "a",
  "code",
]);

const headerElements: ReadonlySet<string> = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

function buildThemeMaps(themeKey: "light" | "dark") {
  const font = fontTokens[themeKey];
  const surface = surfaceTokens[themeKey];
  const status = statusTokens[themeKey];
  const stroke = strokeTokens[themeKey];

  const colorMap: Record<string, string> = {
    default: font.default,
    hint: font.hint,
    disabled: font.disabled,
    annotation: font.annotation,
    "titles-labels": font.titlesLabels,
    "secondary-info": font.secondaryInfo,
    info: font.info,
    danger: font.danger,
    white: font.white,
  };

  const backgroundColorMap: Record<string, string> = {
    "surface-light": surface.light,
    "surface-tint": surface.tint,
    "surface-room": surface.room,
    "surface-neutral": surface.neutral,
    "surface-disabled": surface.disabled,
    "surface-hover": surface.hover,
    "surface-selected": surface.selected,
    "surface-dark": surface.dark,
    "surface-featured": surface.featured,
    "surface-sidebar": surface.sidebar,
    "status-background-info": status.info,
    "status-background-success": status.success,
    "status-background-danger": status.danger,
    "status-background-warning": status.warning,
    "status-background-warning-2": status["warning-2"],
  };

  const strokeColorMap: Record<string, string> = {
    "extra-light": stroke.extraLight,
    light: stroke.light,
    medium: stroke.medium,
    dark: stroke.dark,
    "extra-dark": stroke.extraDark,
    "extra-light-highlight": stroke.extraLightHighlight,
    highlight: stroke.highlight,
    "extra-light-error": stroke.extraLightError,
    error: stroke.error,
  };

  return { font, colorMap, backgroundColorMap, strokeColorMap };
}

type ThemeMaps = ReturnType<typeof buildThemeMaps>;

const themeMaps = {
  light: buildThemeMaps("light"),
  dark: buildThemeMaps("dark"),
};

function parseSpacing(
  value: string | number | undefined,
): number | string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") return value;
  const match = value.match(/^x(\d+)$/);
  if (match) return parseInt(match[1], 10);
  if (value === "none") return 0;
  if (value.endsWith("%")) return value;
  const num = Number(value);
  return isNaN(num) ? undefined : num;
}

export type BoxProps = {
  is?: ElementType;
  className?: string;
  children?: ReactNode;
  fontScale?: string;
  color?: string;
  display?: string;
  flexDirection?: ViewStyle["flexDirection"];
  flexWrap?: ViewStyle["flexWrap"];
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: ViewStyle["flexBasis"];
  alignItems?: string;
  justifyContent?: string;
  gap?: string | number;
  rowGap?: string | number;
  columnGap?: string | number;
  minWidth?: number | string;
  maxWidth?: number | string;
  width?: number | string;
  height?: number | string;
  overflow?: ViewStyle["overflow"];
  padding?: string | number;
  paddingBlock?: string | number;
  paddingInline?: string | number;
  paddingInlineStart?: string | number;
  paddingInlineEnd?: string | number;
  margin?: string | number;
  marginBlock?: string | number;
  marginBlockStart?: string | number;
  marginBlockEnd?: string | number;
  marginInline?: string | number;
  marginInlineStart?: string | number;
  marginInlineEnd?: string | number;
  position?: ViewStyle["position"];
  insetBlockStart?: string | number;
  insetBlockEnd?: string | number;
  insetInlineStart?: string | number;
  insetInlineEnd?: string | number;
  zIndex?: number;
  alignSelf?: string;
  minHeight?: number | string;
  maxHeight?: number | string;
  backgroundColor?: string;
  borderWidth?: string | number;
  borderColor?: string;
  borderRadius?: string | number;
  withTruncatedText?: boolean;
  onClick?: (() => void) | undefined;
  onPress?: (() => void) | undefined;
  disabled?: boolean;
  style?: StyleProp<ViewStyle | TextStyle>;
  [key: string]: unknown;
};

function resolveColor(
  maps: ThemeMaps,
  value: string | undefined,
): string | undefined {
  if (!value) return undefined;
  return maps.colorMap[value] ?? value;
}

function resolveRadius(value: string | number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "number") return value;
  return (radius as Record<string, number>)[value];
}

function buildViewStyle(props: BoxProps, maps: ThemeMaps): ViewStyle {
  const s: ViewStyle = {};
  if (props.flexDirection) s.flexDirection = props.flexDirection;
  if (props.flexWrap) s.flexWrap = props.flexWrap;
  if (props.flexGrow !== undefined) s.flexGrow = props.flexGrow;
  if (props.flexShrink !== undefined) s.flexShrink = props.flexShrink;
  if (props.flexBasis !== undefined) s.flexBasis = props.flexBasis;
  if (props.alignItems)
    s.alignItems = props.alignItems as ViewStyle["alignItems"];
  if (props.justifyContent)
    s.justifyContent = props.justifyContent as ViewStyle["justifyContent"];

  const pad = parseSpacing(props.padding);
  if (pad !== undefined) s.padding = pad;
  const padBlock = parseSpacing(props.paddingBlock);
  if (padBlock !== undefined) s.paddingVertical = padBlock;
  const padInline = parseSpacing(props.paddingInline);
  if (padInline !== undefined) s.paddingHorizontal = padInline;
  const padStart = parseSpacing(props.paddingInlineStart);
  if (padStart !== undefined) s.paddingStart = padStart;
  const padEnd = parseSpacing(props.paddingInlineEnd);
  if (padEnd !== undefined) s.paddingEnd = padEnd;

  const g = parseSpacing(props.gap);
  if (g !== undefined) s.gap = g;
  const rg = parseSpacing(props.rowGap);
  if (rg !== undefined) s.rowGap = rg;
  const cg = parseSpacing(props.columnGap);
  if (cg !== undefined) s.columnGap = cg;

  if (props.alignSelf) s.alignSelf = props.alignSelf as ViewStyle["alignSelf"];

  if (props.minWidth !== undefined)
    s.minWidth = parseSpacing(props.minWidth) as ViewStyle["minWidth"];
  if (props.maxWidth !== undefined)
    s.maxWidth = parseSpacing(props.maxWidth) as ViewStyle["maxWidth"];
  if (props.width !== undefined) {
    const w = props.width === "full" ? "100%" : parseSpacing(props.width);
    if (w !== undefined) s.width = w as ViewStyle["width"];
  }
  if (props.minHeight !== undefined)
    s.minHeight = parseSpacing(props.minHeight) as ViewStyle["minHeight"];
  if (props.maxHeight !== undefined)
    s.maxHeight = parseSpacing(props.maxHeight) as ViewStyle["maxHeight"];
  if (props.height !== undefined)
    s.height = parseSpacing(props.height) as ViewStyle["height"];
  if (props.overflow) s.overflow = props.overflow;

  if (props.position) s.position = props.position;
  const ibs = parseSpacing(props.insetBlockStart);
  if (ibs !== undefined) s.top = ibs;
  const ibe = parseSpacing(props.insetBlockEnd);
  if (ibe !== undefined) s.bottom = ibe;
  const iis = parseSpacing(props.insetInlineStart);
  if (iis !== undefined) s.start = iis as ViewStyle["start"];
  const iie = parseSpacing(props.insetInlineEnd);
  if (iie !== undefined) s.end = iie as ViewStyle["end"];
  if (props.zIndex !== undefined) s.zIndex = props.zIndex;

  const m = parseSpacing(props.margin);
  if (m !== undefined) s.margin = m;
  const mb = parseSpacing(props.marginBlock);
  if (mb !== undefined) s.marginVertical = mb;
  const mbs = parseSpacing(props.marginBlockStart);
  if (mbs !== undefined) s.marginTop = mbs;
  const mbe = parseSpacing(props.marginBlockEnd);
  if (mbe !== undefined) s.marginBottom = mbe;
  const mi = parseSpacing(props.marginInline);
  if (mi !== undefined) s.marginHorizontal = mi;
  const mis = parseSpacing(props.marginInlineStart);
  if (mis !== undefined) s.marginStart = mis as ViewStyle["marginStart"];
  const mie = parseSpacing(props.marginInlineEnd);
  if (mie !== undefined) s.marginEnd = mie as ViewStyle["marginEnd"];

  if (props.backgroundColor) {
    s.backgroundColor =
      maps.backgroundColorMap[props.backgroundColor] ?? props.backgroundColor;
  }
  if (props.borderWidth !== undefined) {
    const bw =
      props.borderWidth === "none" ? 0 : parseSpacing(props.borderWidth);
    if (typeof bw === "number") s.borderWidth = bw;
  }
  if (props.borderColor) {
    s.borderColor = maps.strokeColorMap[props.borderColor] ?? props.borderColor;
  }
  const r = resolveRadius(props.borderRadius);
  if (r !== undefined) s.borderRadius = r;

  return s;
}

function buildTextStyle(
  maps: ThemeMaps,
  fontScale: string | undefined,
  color: string | undefined,
): TextStyle {
  const s: TextStyle = {};
  if (fontScale) {
    const scale = (
      scales as Record<
        string,
        {
          fontSize: number;
          lineHeight: number;
          fontWeight: number;
          letterSpacing: number;
        }
      >
    )[fontScale];
    if (scale) {
      s.fontSize = scale.fontSize;
      s.lineHeight = scale.lineHeight;
      s.fontWeight = scale.fontWeight.toString() as TextStyle["fontWeight"];
      s.letterSpacing = scale.letterSpacing;
    }
  }
  const c = resolveColor(maps, color);
  if (c) s.color = c;
  return s;
}

function Box({
  is,
  children,
  fontScale,
  color,
  display,
  withTruncatedText,
  onClick,
  onPress,
  disabled,
  style,
  ...rest
}: BoxProps) {
  const scheme = useColorScheme();
  const maps = themeMaps[scheme === "dark" ? "dark" : "light"];
  const hidden = display === "none";
  const hiddenStyle = hidden ? ({ display: "none" } as const) : undefined;

  const tag = typeof is === "string" ? is : undefined;
  const isInline = tag !== undefined && textElements.has(tag);
  const isHeader = tag !== undefined && headerElements.has(tag);
  let handler = onPress ?? onClick;

  if (tag === "a" && !handler) {
    const href = rest.href as string | undefined;
    if (href) {
      handler = () => {
        // oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
        Linking.openURL(href).catch(() => undefined);
      };
    }
  }

  if (tag === "img") {
    const src = rest.src as string | undefined;
    if (src) {
      const imgWidth = parseSpacing(rest.width);
      const imgHeight = parseSpacing(rest.height);
      return (
        <Image
          source={{ uri: src }}
          style={[
            { width: imgWidth ?? undefined, height: imgHeight ?? undefined },
            hiddenStyle,
            style as any,
          ]}
          resizeMode="contain"
          accessibilityLabel={rest.alt as string | undefined}
        />
      );
    }
    return null;
  }

  if (isInline || isHeader) {
    const textStyle = buildTextStyle(maps, fontScale, color);
    const restFontSize = rest.fontSize;
    if (restFontSize !== undefined) {
      const parsed = parseSpacing(restFontSize as string | number);
      if (typeof parsed === "number") {
        textStyle.fontSize = parsed;
        textStyle.lineHeight = parsed;
      }
    }
    if (tag === "code") {
      textStyle.fontFamily = "monospace";
    }
    if (tag === "a" && !color) {
      textStyle.color = maps.font.info;
    }
    const textElement = (
      <Text
        style={[textStyle, hiddenStyle, style as TextStyle]}
        numberOfLines={withTruncatedText ? 1 : undefined}
        accessibilityRole={isHeader ? "header" : undefined}
      >
        {children}
      </Text>
    );
    if (handler) {
      return (
        <Pressable onPress={handler} disabled={disabled}>
          {textElement}
        </Pressable>
      );
    }
    return textElement;
  }

  if (tag === "input" || tag === "textarea") {
    const inputViewStyle = buildViewStyle(rest, maps);
    const inputTextStyle = buildTextStyle(maps, fontScale, color);
    const inputDefaults: TextStyle = { fontSize: 14 };
    if (!inputViewStyle.borderWidth && rest.borderWidth !== "none") {
      inputDefaults.borderWidth = 1;
      inputDefaults.borderColor = "#cbced1";
      inputDefaults.borderRadius = 4;
    }
    if (!inputViewStyle.paddingHorizontal) inputDefaults.paddingHorizontal = 12;
    if (!inputViewStyle.paddingVertical) inputDefaults.paddingVertical = 8;
    return (
      <TextInput
        multiline={tag === "textarea"}
        editable={!disabled}
        placeholderTextColor={maps.colorMap.hint}
        style={[
          inputDefaults,
          inputViewStyle as TextStyle,
          inputTextStyle,
          hiddenStyle,
          style as TextStyle,
        ]}
        {...(rest as Record<string, unknown>)}
      />
    );
  }

  const viewStyle = buildViewStyle(rest, maps);
  // display is destructured above and not in rest; apply the CSS flex→row default here.
  if (display === "flex" && !rest.flexDirection) {
    viewStyle.flexDirection = "row";
  }

  let content = children;
  if (typeof children === "string" || typeof children === "number") {
    content = (
      <Text
        style={buildTextStyle(maps, fontScale, color)}
        numberOfLines={withTruncatedText ? 1 : undefined}
      >
        {children}
      </Text>
    );
  }

  if (handler) {
    return (
      <Pressable
        onPress={handler}
        disabled={disabled}
        style={[viewStyle, hiddenStyle, style as ViewStyle]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={[viewStyle, hiddenStyle, style as ViewStyle]}>{content}</View>
  );
}

export default Box;
