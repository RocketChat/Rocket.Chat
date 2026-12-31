declare module 'react-native' {
	import type { ElementType, ForwardRefExoticComponent, RefAttributes } from 'react';

	// A stand-in until the repository depends on `react-native`: a component `styled()` takes, whose props are open
	type AnimatedValue = { readonly animatedValue: unique symbol };
	type Animation = { start(): void; stop(): void };

	export const ActivityIndicator: ElementType;
	export const Animated: {
		View: ElementType;
		Value: new (value: number) => AnimatedValue;
		delay(time: number): Animation;
		loop(animation: Animation): Animation;
		sequence(animations: Animation[]): Animation;
		timing(value: AnimatedValue, config: { toValue: number; duration: number; useNativeDriver: boolean }): Animation;
	};
	export const Image: ForwardRefExoticComponent<Record<string, unknown> & RefAttributes<unknown>>;
	export const Linking: { openURL(url: string): Promise<unknown> };
	export const Modal: ElementType;
	export const PanResponder: { create(handlers: object): { panHandlers: object } };
	export const Platform: { OS: string };
	export const Pressable: ElementType;
	export const ScrollView: ElementType;
	export const StyleSheet: { flatten(style: unknown): { color?: string } | undefined };
	export const Text: ElementType;
	export const TextInput: ElementType;
	export const View: ElementType;
}
