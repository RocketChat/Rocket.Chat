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

type Fit = { objectFit?: keyof typeof resizeModes };

type ImageOptions = Fit & { variants?: Record<string, Record<string, Fit>> };

/** Declares an image frame that keeps its `objectFit`, which Tamagui takes for a style of the web and drops. */
export const styledImage = ({ objectFit, ...options }: ImageOptions) => {
	const ImageFrame = styled(Image, options as Record<string, unknown>) as ComponentType<Record<string, unknown>>;
	const variants = Object.entries(options.variants ?? {});

	const FittedImage = (props: Record<string, unknown>) => {
		const own = options.variants?.objectFit ? undefined : (props as Fit).objectFit;
		const fit = variants.reduce((current, [name, looks]) => looks[String(props[name])]?.objectFit ?? current, own ?? objectFit);

		return createElement(ImageFrame, { ...props, resizeMode: fit && resizeModes[fit] });
	};

	return FittedImage;
};
