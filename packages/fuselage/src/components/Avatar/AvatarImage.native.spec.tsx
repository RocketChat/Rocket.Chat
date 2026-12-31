import { render } from '@testing-library/react';
import { cloneElement } from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';

type Props = Record<string, unknown> & { children?: ReactNode; render?: ReactElement };

const mockDrawn = jest.fn<void, [host: string, props: Props]>();

jest.mock(
	'react-native',
	() => ({
		Pressable: (props: Props) => {
			mockDrawn('Pressable', props);
			return props.children;
		},
	}),
	{ virtual: true },
);

// Frames that report their look with what they are given, and are drawn as the element they are handed
jest.mock('../../primitives', () => ({
	Image: 'Image',
	View: 'View',
	Pressable: jest.requireActual('../../primitives/Pressable/Pressable.native').Pressable,
	styled:
		(host: string, look: object) =>
		({ children, render, ...props }: Props) => {
			mockDrawn(host, { ...look, ...props });
			return render ? cloneElement(render, {}, children) : children;
		},
}));

// Not imported, because the types of the primitives follow the platform, which is the web here
const AvatarImage = jest.requireActual<{ default: ComponentType<Props> }>('./AvatarImage.native').default;

const drawn = (host: string) => mockDrawn.mock.calls.filter(([name]) => name === host).map(([, props]) => props);

const hiddenOf = (host: string) => drawn(host).map((props) => props['aria-hidden']);

beforeEach(() => mockDrawn.mockClear());

describe('AvatarImage on React Native', () => {
	it('takes the press on a frame that fills the avatar, because an image sized by a pressable without a size is not drawn', () => {
		const onPress = jest.fn();
		render(<AvatarImage url='cat.png' onPress={onPress} />);

		expect(mockDrawn.mock.calls.map(([host]) => host)).toEqual(['View', 'Pressable', 'Image']);
		expect(drawn('View')).toEqual([expect.objectContaining({ width: '100%', height: '100%' })]);
		(drawn('Pressable')[0].onPress as () => void)();
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	it('draws nothing but the image when nobody listens', () => {
		render(<AvatarImage url='cat.png' />);

		expect(mockDrawn.mock.calls.map(([host]) => host)).toEqual(['Image']);
	});

	it.each([
		[true, true],
		['true', true],
		[false, false],
		['false', false],
		[undefined, undefined],
	])('takes aria-hidden %p as %p, which React Native only reads as a boolean', (given, expected) => {
		render(<AvatarImage url='cat.png' aria-hidden={given} onPress={jest.fn()} />);

		expect(hiddenOf('Image')).toEqual([expected]);
		expect(hiddenOf('Pressable')).toEqual([expected]);
	});
});
