import { styled } from '@tamagui/core';
import { createElement, type ComponentType } from 'react';
import { Image } from 'react-native';

const resizeModes = {
	'contain': 'contain',
	'cover': 'cover',
	'fill': 'stretch',
	'none': 'none',
	'scale-down': 'contain',
} as const;

type Fit = keyof typeof resizeModes;

type Fits = Record<string, Record<string, { objectFit?: Fit }>>;

type Props = Record<string, unknown>;

type ImageOptions = { objectFit?: Fit; variants?: Fits };

type ImageFrame = { Frame: ComponentType<Props>; defaults: Props; fits: Fits };

const imageFrames = new WeakMap<object, ImageFrame>();

/** Tells an image frame, `Image` included, from any other base. */
export const isImageFrame = (base: object) => imageFrames.has(base);

const mergeDefaults = (parent: Props, own: Props): Props => ({
	...Object.fromEntries(Object.entries(parent).filter(([name]) => !(name in own))),
	...own,
});

const mergeFits = (parent: Fits, own: Fits): Fits => {
	const merged = { ...parent };
	for (const [name, options] of Object.entries(own)) {
		merged[name] = { ...parent[name] };
		for (const [option, look] of Object.entries(options)) {
			merged[name][option] = { ...parent[name]?.[option], ...look };
		}
	}
	return merged;
};

/** Finds how a picture is fitted as the web does: the way it is rendered with, or else the last look of its frame that says it. */
const fitOf = ({ defaults, fits }: ImageFrame, props: Props) => {
	if (props.objectFit && !fits.objectFit) {
		return props.objectFit as Fit;
	}

	return Object.keys({ ...defaults, ...props }).reduce<Fit | undefined>((current, name) => {
		const value = props[name] ?? defaults[name];
		const own = name === 'objectFit' && !fits.objectFit ? (value as Fit | undefined) : fits[name]?.[String(value)]?.objectFit;
		return own ?? current;
	}, undefined);
};

/** Declares an image frame that keeps its `objectFit`, which Tamagui takes for a style of the web and drops. */
export const styledImage = (options: ImageOptions, base?: object) => {
	const { objectFit, ...look } = options;
	const { variants, ...own } = options;
	const parent = base && imageFrames.get(base);
	const frame: ImageFrame = {
		Frame: styled(parent?.Frame ?? Image, look as Props) as ComponentType<Props>,
		defaults: mergeDefaults(parent?.defaults ?? {}, own),
		fits: mergeFits(parent?.fits ?? {}, variants ?? {}),
	};

	const FittedImage = (props: Props) => {
		const fit = fitOf(frame, props);

		return createElement(frame.Frame, { ...props, resizeMode: fit && resizeModes[fit] });
	};

	imageFrames.set(FittedImage, frame);

	return FittedImage;
};
