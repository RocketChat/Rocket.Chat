import { render } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';

type Props = Record<string, unknown> & { children?: ReactNode };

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

jest.mock('../../primitives', () => ({
	Image: 'Image',
	Pressable: jest.requireActual('../../primitives/Pressable/Pressable.native').Pressable,
	styled: (host: string) => (props: Props) => {
		mockDrawn(host, props);
		return null;
	},
}));

// Not imported, because the types of the primitives follow the platform, which is the web here
const AvatarImage = jest.requireActual<{ default: ComponentType<Props> }>('./AvatarImage.native').default;

const hiddenOf = (host: string) => mockDrawn.mock.calls.filter(([name]) => name === host).map(([, props]) => props['aria-hidden']);

beforeEach(() => mockDrawn.mockClear());

describe('AvatarImage on React Native', () => {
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
