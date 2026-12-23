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

const resizeModeOf = (options: Parameters<typeof styledImage>[0], props: Record<string, unknown> = {}) => {
	const Picture = styledImage(options);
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
		expect(resizeModeOf({ objectFit: 'cover', variants }, { wide: false })).toBe('cover');
	});
});
