import { screen } from '@testing-library/react';

import { Image } from '.';
import { render } from '../../testing';
import { styled } from '../styled';

const Picture = styled(Image, { render: 'img', objectFit: 'cover', variants: { round: { true: { borderRadius: 'full' }, false: {} } } });

describe('Image', () => {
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

	it('declares frames of an image, which holds no text and no children', () => {
		// @ts-expect-error an image sets no font
		styled(Image, { render: 'img', fontSize: 14 });
		// @ts-expect-error a primitive to declare frames from, not an element
		const bare = <Image src='cat.png' />;
		// @ts-expect-error an image has no children
		const withChildren = <Picture src='cat.png'>A cat</Picture>;

		expect([bare, withChildren]).toHaveLength(2);
	});
});
