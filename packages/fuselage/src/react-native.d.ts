declare module 'react-native' {
	import type { ElementType, ForwardRefExoticComponent, RefAttributes } from 'react';

	// A stand-in until the repository depends on `react-native`: a component `styled()` takes, whose props are open
	export const ActivityIndicator: ElementType;
	export const Image: ForwardRefExoticComponent<Record<string, unknown> & RefAttributes<unknown>>;
	export const Linking: { openURL(url: string): Promise<unknown> };
	export const Modal: ElementType;
	export const Platform: { OS: string };
	export const Pressable: ElementType;
	export const ScrollView: ElementType;
	export const StyleSheet: { flatten(style: unknown): { color?: string } | undefined };
	export const Text: ElementType;
	export const TextInput: ElementType;
	export const View: ElementType;
}
