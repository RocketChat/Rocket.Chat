import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';

type Props = Record<string, unknown> & { children?: ReactNode };

const mockDrawn = jest.fn<void, [host: string, props: Props]>();
const mockOpenURL = jest.fn((_url: string) => Promise.resolve());

jest.mock(
	'react-native',
	() => ({
		Linking: { openURL: (url: string) => mockOpenURL(url) },
		Pressable: (props: Props) => {
			mockDrawn('Pressable', props);
			return props.children;
		},
	}),
	{ virtual: true },
);

// The primitives of React Native, each reporting what it is asked to draw
jest.mock('../../primitives', () => {
	const primitive = (host: string) => (props: Props) => {
		mockDrawn(host, props);
		return createElement('div', { 'data-testid': host }, props.children);
	};

	return {
		Image: primitive('Image'),
		Pressable: jest.requireActual('../../primitives/Pressable/Pressable.native').Pressable,
		Text: primitive('Text'),
		TextField: primitive('TextField'),
		View: primitive('View'),
	};
});

// Not imported, because the types of the primitives follow the platform, which is the web here
const Box = jest.requireActual<{ default: ComponentType<Props> }>('./Box.native').default;

const drawn = (host: string) => mockDrawn.mock.calls.filter(([name]) => name === host).map(([, props]) => props);

beforeEach(() => {
	mockDrawn.mockClear();
	mockOpenURL.mockClear();
});

describe('Box on React Native', () => {
	it('names a color by its theme key, and leaves any other color as it is', () => {
		render(
			<Box backgroundColor='surface-tint' borderColor='extra-light' color='hint'>
				Text
			</Box>,
		);
		render(
			<Box backgroundColor='status-background-info' borderColor='teal' color='#fff'>
				Text
			</Box>,
		);

		expect(drawn('View')).toMatchObject([
			{ backgroundColor: 'rcx-surface-tint', borderColor: 'rcx-stroke-extra-light' },
			{ backgroundColor: 'rcx-status-background-info', borderColor: 'teal' },
		]);
		expect(drawn('Text')).toMatchObject([{ color: 'rcx-font-hint' }, { color: '#fff' }]);
	});

	it('reads the sizes of the styling props', () => {
		render(<Box padding='x8' paddingBlock='x4' margin='none' width='full' height='50%' borderRadius='large' borderWidth='x2' />);

		expect(drawn('View')[0]).toMatchObject({
			padding: 8,
			paddingVertical: 4,
			margin: 0,
			width: '100%',
			height: '50%',
			borderRadius: 8,
			borderWidth: 2,
		});
	});

	it('leaves out a size it cannot read', () => {
		render(<Box width='auto' height='90vh' borderWidth='default' />);

		expect(drawn('View')[0]).not.toHaveProperty('width');
		expect(drawn('View')[0]).not.toHaveProperty('height');
		expect(drawn('View')[0]).not.toHaveProperty('borderWidth');
	});

	it('lays a flex container out in a row unless told otherwise', () => {
		render(<Box display='flex' />);
		render(<Box display='flex' flexDirection='column' />);
		render(<Box />);

		expect(drawn('View').map(({ flexDirection }) => flexDirection)).toEqual(['row', 'column', undefined]);
	});

	it('wraps the text it holds, as one run or around the elements in it', () => {
		render(
			<Box fontScale='p2'>
				{'one '}
				{2}
			</Box>,
		);
		expect(screen.getAllByTestId('Text')).toHaveLength(1);
		expect(drawn('Text')[0]).toMatchObject({ fontSize: 14, lineHeight: '20px', fontWeight: '400' });

		mockDrawn.mockClear();
		render(
			<Box>
				{'before '}
				<i />
				{' after'}
			</Box>,
		);
		expect(drawn('Text').map(({ children }) => children)).toEqual(['before ', ' after']);
	});

	it('draws a heading and the inline tags as text', () => {
		render(<Box is='h3'>Title</Box>);
		render(<Box is='code'>yarn</Box>);

		expect(drawn('View')).toHaveLength(0);
		expect(drawn('Text')).toMatchObject([{ role: 'heading' }, { fontFamily: 'monospace' }]);
	});

	it('sizes a text on its own, with a line as high as the text', () => {
		render(
			<Box is='span' fontScale='p2' fontSize='x20'>
				Large
			</Box>,
		);

		expect(drawn('Text')[0]).toMatchObject({ fontSize: 20, lineHeight: '20px', fontWeight: '400' });
	});

	it('opens the address of a link, unless it has a handler of its own', () => {
		const onClick = jest.fn();
		render(
			<Box is='a' href='https://rocket.chat'>
				Link
			</Box>,
		);
		render(
			<Box is='a' href='https://rocket.chat' color='danger' onClick={onClick}>
				Link
			</Box>,
		);

		const [opens, calls] = drawn('Pressable') as { onPress: () => void }[];
		opens.onPress();
		expect(mockOpenURL).toHaveBeenCalledWith('https://rocket.chat');
		calls.onPress();
		expect(mockOpenURL).toHaveBeenCalledTimes(1);
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(drawn('Text')).toMatchObject([{ color: 'rcx-font-info' }, { color: 'rcx-font-danger' }]);
	});

	it('takes the press as the view itself, and only when somebody listens', () => {
		const onPress = jest.fn();
		render(<Box />);
		render(<Box onPress={onPress} onClick={() => onPress('click')} disabled />);

		const [still, pressable] = drawn('View') as { render?: ReactElement<{ onPress: () => void }> }[];
		expect(still).not.toHaveProperty('render');
		expect(pressable.render?.props).toMatchObject({ disabled: true });
		pressable.render?.props.onPress();
		expect(onPress.mock.calls).toEqual([[]]);
	});

	it('fits an image inside its size unless its style says otherwise', () => {
		render(<Box is='img' src='cat.png' alt='A cat' width='x36' height={20} />);
		render(<Box is='img' src='cat.png' style={[{ opacity: 0.5 }, { objectFit: 'cover' }]} />);
		render(<Box is='img' alt='No picture' />);

		expect(drawn('Image')).toMatchObject([
			{ 'src': 'cat.png', 'aria-label': 'A cat', 'width': 36, 'height': 20, 'objectFit': 'contain' },
			{ src: 'cat.png', objectFit: 'cover' },
		]);
	});

	it('gives an input its styles read, and the rest of its props as they are', () => {
		render(<Box is='input' type='email' placeholder='Email' borderWidth='none' />);
		render(<Box is='textarea' disabled />);

		expect(drawn('TextField')).toMatchObject([
			{ type: 'email', placeholder: 'Email', borderWidth: 0, multiline: false },
			{ disabled: true, multiline: true, borderWidth: 1, borderColor: 'rcx-stroke-light', borderRadius: 'medium' },
		]);
	});

	it('pads an input, and lets its own padding on an axis win over the one on all sides', () => {
		render(<Box is='input' />);
		render(<Box is='input' paddingInline='x20' padding='x4' />);

		const [plain, padded] = drawn('TextField');
		expect(plain).toMatchObject({ paddingVertical: 8, paddingHorizontal: 12 });
		expect(padded).toMatchObject({ padding: 4, paddingVertical: 8, paddingHorizontal: 20 });
		// The primitive takes the last one that applies
		expect(Object.keys(padded).indexOf('paddingHorizontal')).toBeGreaterThan(Object.keys(padded).indexOf('padding'));
	});

	it('reports what is typed in an input', () => {
		const onChange = jest.fn();
		const onChangeText = jest.fn();
		render(<Box is='input' onChange={onChange} onChangeText={onChangeText} />);

		(drawn('TextField')[0].onChange as (text: string) => void)('Ada');

		expect(onChange).toHaveBeenCalledWith({ target: { value: 'Ada' } });
		expect(onChangeText).toHaveBeenCalledWith('Ada');
	});
});
