import { screen } from '@testing-library/react';

import { Image } from '.';
import { render } from '../../testing';
import { styled } from '../styled';

const Picture = styled(Image, { objectFit: 'cover', variants: { round: { true: { borderRadius: 'full' }, false: {} } } });

describe('Image', () => {
	it('is an image on its own', () => {
		render(<Image src='cat.png' alt='A cat' borderRadius='medium' />);

		expect(screen.getByRole('img', { name: 'A cat' })).toHaveAttribute('src', 'cat.png');
	});

	it('gives its frames an address and an alternative text', () => {
		render(<Picture src='cat.png' alt='A cat' />);

		expect(screen.getByRole('img', { name: 'A cat' })).toHaveAttribute('src', 'cat.png');
	});

	it('keeps the attributes of the element the frame renders', () => {
		render(<Picture round src='cat.png' alt='A cat' render={<img alt='' id='cat' draggable={false} />} />);

		const image = screen.getByRole('img', { name: 'A cat' });
		expect(image).toHaveAttribute('src', 'cat.png');
		expect(image).toHaveAttribute('id', 'cat');
		expect(image).toHaveAttribute('draggable', 'false');
	});

	it('holds no text and no children', () => {
		// @ts-expect-error an image sets no font
		styled(Image, { fontSize: 14 });
		// @ts-expect-error an image has no children
		const withChildren = <Image src='cat.png'>A cat</Image>;

		expect(withChildren).toBeDefined();
	});
});
