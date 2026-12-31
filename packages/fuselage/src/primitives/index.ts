// A primitive hides how something is drawn or handled, so nothing above it has to know. That can be Tamagui, a platform
// API, or whether an icon is a font character or an SVG. Frames are declared from the frameable ones, `View`, `Text`,
// `Icon`, `Image` and `TextField`, or from other frames.
//
// The zero-runtime build takes `View`, `Text` and `styled` from `@tamagui/core` instead, and each other primitive from the module of its name
export type { Frame, FrameablePrimitive } from './Frame';
export { Icon } from './Icon';
export { Image } from './Image';
export { Overlay } from './Overlay';
export { Pressable } from './Pressable';
export { ScrollArea } from './ScrollArea';
export { styled } from './styled';
export { Text } from './Text';
export { TextField } from './TextField';
export { View } from './View';
