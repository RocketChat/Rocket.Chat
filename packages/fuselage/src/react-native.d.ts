declare module 'react-native' {
	import type { ElementType, ForwardRefExoticComponent, RefAttributes } from 'react';

	// A stand-in until the repository depends on `react-native`: a component `styled()` takes, whose props are open
	export const Image: ForwardRefExoticComponent<Record<string, unknown> & RefAttributes<unknown>>;
	export const Pressable: ElementType;
	export const Text: ElementType;
	export const TextInput: ElementType;
	export const View: ElementType;

	// The parts of the API the native leaves call, typed as React Native types them
	export type LayoutChangeEvent = { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } };
	export const BackHandler: {
		addEventListener(event: 'hardwareBackPress', handler: () => boolean | null | undefined): { remove(): void };
	};
	export const I18nManager: { isRTL: boolean };
	export const StyleSheet: { absoluteFill: Record<string, number | string> };
}
