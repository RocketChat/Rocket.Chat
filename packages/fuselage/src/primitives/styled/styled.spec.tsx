import { screen } from '@testing-library/react';

import { styled } from '.';
import { Image, Pressable, ScrollArea, Text, TextField, View } from '..';
import { render } from '../../testing';

const Base = styled(View, {
	opacity: 0.5,
	minWidth: 10,
	variants: {
		size: { small: { minHeight: 20 }, large: { minHeight: 40 } },
		open: { true: { minWidth: 30 }, false: {} },
	},
});

const Derived = styled(Base, {
	opacity: 0.25,
	size: 'small',
	variants: {
		size: { large: { maxHeight: 50 }, huge: { minHeight: 60 } },
		tone: { calm: { maxWidth: 70 } },
	},
});

const frame = () => screen.getByTestId('frame');

describe('A frame made from another', () => {
	it('has the look of its base, and its own over it', () => {
		render(<Derived data-testid='frame' />);

		expect(frame()).toHaveStyle({ opacity: '0.25', minWidth: '10px', minHeight: '20px' });
	});

	it('takes the variants of its base and its own', () => {
		render(<Derived data-testid='frame' open tone='calm' size='huge' />);

		expect(frame()).toHaveStyle({ minWidth: '30px', maxWidth: '70px', minHeight: '60px' });
	});

	it('takes a variant of its base by default, under a condition too', () => {
		const Conditional = styled(Base, { size: { default: 'large', hover: 'small' } });
		render(<Conditional data-testid='frame' />);

		expect(frame()).toHaveStyle({ minHeight: '40px' });
	});

	it('adds to an option of its base', () => {
		render(<Derived data-testid='frame' size='large' />);

		expect(frame()).toHaveStyle({ minHeight: '40px', maxHeight: '50px' });
	});

	it('leaves its base as it was', () => {
		render(<Base data-testid='frame' size='large' />);

		expect(frame()).toHaveStyle({ opacity: '0.5', minHeight: '40px' });
		expect(frame()).not.toHaveStyle({ maxHeight: '50px' });
	});

	it('is made from a frame of any frameable primitive', () => {
		const Label = styled(styled(Text, { fontSize: 14 }), { fontWeight: '700' });
		const Picture = styled(styled(Image, { objectFit: 'cover' }), { opacity: 0.5 });
		const Field = styled(styled(TextField, { fontSize: 14 }), { placeholderTextColor: 'rcx-font-hint' });

		render(
			<>
				<Label>Ada</Label>
				<Picture src='cat.png' alt='A cat' />
				<Field type='email' placeholder='Your e-mail' />
			</>,
		);

		expect(screen.getByText('Ada')).toHaveStyle({ fontSize: '14px', fontWeight: '700' });
		expect(screen.getByRole('img', { name: 'A cat' })).toHaveStyle({ objectFit: 'cover', opacity: '0.5' });
		expect(screen.getByPlaceholderText('Your e-mail')).toHaveAttribute('type', 'email');
	});

	it('is checked against the variants and the kind of its base', () => {
		const rejected = [
			// @ts-expect-error no variant has this option
			<Derived key={1} size='tiny' />,
			// @ts-expect-error neither frame declares this variant
			<Derived key={2} shape='round' />,
		];
		// @ts-expect-error a default is an option of the variant
		styled(Base, { size: 'tiny' });
		// @ts-expect-error a box sets no font, through a frame either
		styled(Derived, { fontSize: 14 });
		// @ts-expect-error `minHeight` is a variant of the base, and not a style of its frames
		styled(styled(View, { variants: { minHeight: { low: { minWidth: 10 } } } }), { variants: { tone: { calm: { minHeight: 20 } } } });

		expect(rejected).toHaveLength(2);
	});
});

it('declares no frame from a primitive that is not frameable, or from a component', () => {
	const declare = () => [
		// @ts-expect-error a pressable is given the frame it renders
		styled(Pressable, {}),
		// @ts-expect-error a scroll area is more than one element
		styled(ScrollArea, {}),
		// @ts-expect-error a component is not a frame
		styled(() => null, {}),
	];

	expect(declare).toBeDefined();
});
