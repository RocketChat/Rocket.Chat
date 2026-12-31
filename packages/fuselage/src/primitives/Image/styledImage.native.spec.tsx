import { render } from '@testing-library/react';

import { styledImage } from './styledImage.native';

const drawn = jest.fn();

jest.mock(
	'react-native',
	() => ({
		Image: (props: object) => {
			drawn(props);
			return null;
		},
	}),
	{ virtual: true },
);

const resizeModeOf = (options: Parameters<typeof styledImage>[0], props: Record<string, unknown> = {}, base?: object) => {
	const Picture = styledImage(options, base);
	render(<Picture src='cat.png' {...props} />);
	expect(drawn).toHaveBeenLastCalledWith(expect.objectContaining({ src: 'cat.png' }));
	return drawn.mock.lastCall[0].resizeMode;
};

describe('An image frame on React Native', () => {
	it('fits the picture the way the frame declares', () => {
		expect(resizeModeOf({ objectFit: 'contain' })).toBe('contain');
		expect(resizeModeOf({ objectFit: 'fill' })).toBe('stretch');
		expect(resizeModeOf({})).toBeUndefined();
	});

	it('fits the picture the way it is rendered', () => {
		expect(resizeModeOf({ objectFit: 'contain' }, { objectFit: 'cover' })).toBe('cover');
	});

	it('fits the picture the way of the variant it is given', () => {
		const variants = {
			objectFit: { 'contain': { objectFit: 'contain' }, 'scale-down': { objectFit: 'scale-down' } },
			wide: { true: {}, false: {} },
		} as const;

		expect(resizeModeOf({ objectFit: 'cover', variants }, { objectFit: 'scale-down', wide: true })).toBe('contain');
		expect(resizeModeOf({ objectFit: 'cover', variants }, { wide: false })).toBeUndefined();
	});

	it('fits the picture the way it is rendered, whatever variant it is given', () => {
		const variants = { wide: { true: { objectFit: 'contain' } } } as const;

		expect(resizeModeOf({ variants }, { wide: true, objectFit: 'cover' })).toBe('cover');
		expect(resizeModeOf({ variants }, { objectFit: 'cover', wide: true })).toBe('cover');
	});

	describe('made from another', () => {
		const Base = styledImage({ objectFit: 'cover', variants: { size: { small: { objectFit: 'contain' }, large: { objectFit: 'fill' } } } });

		it('fits the picture the way its base does', () => {
			expect(resizeModeOf({}, {}, Base)).toBe('cover');
			expect(resizeModeOf({}, { size: 'small' }, Base)).toBe('contain');
			expect(resizeModeOf({}, {}, styledImage({}, Base))).toBe('cover');
		});

		it('fits the picture its own way', () => {
			expect(resizeModeOf({ objectFit: 'none' }, {}, Base)).toBe('none');
			expect(resizeModeOf({ objectFit: 'none' }, { size: 'small' }, Base)).toBe('contain');
		});

		it('takes an option of a variant of its base by default', () => {
			const options = { size: 'large' } as object;

			expect(resizeModeOf(options, {}, Base)).toBe('stretch');
			expect(resizeModeOf(options, { size: 'small' }, Base)).toBe('contain');
			expect(resizeModeOf(options, { size: undefined }, Base)).toBe('stretch');
		});

		it('adds to an option of its base', () => {
			const options = { variants: { size: { large: { borderRadius: 'full' } } } } as object;

			expect(resizeModeOf(options, { size: 'large' }, Base)).toBe('stretch');
		});

		it('adds options to a variant of its base', () => {
			const variants = { size: { large: { objectFit: 'none' }, huge: { objectFit: 'fill' } } } as const;

			expect(resizeModeOf({ variants }, { size: 'small' }, Base)).toBe('contain');
			expect(resizeModeOf({ variants }, { size: 'large' }, Base)).toBe('none');
			expect(resizeModeOf({ variants }, { size: 'huge' }, Base)).toBe('stretch');
		});
	});
});
