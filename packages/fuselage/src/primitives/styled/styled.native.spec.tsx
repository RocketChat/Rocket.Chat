import { render } from '@testing-library/react';
import type { ComponentType } from 'react';

import { Image } from '../Image/Image.native';
import { TextField } from '../TextField/TextField.native';
import { styled } from './styled.native';

const drawn = jest.fn();

jest.mock(
	'react-native',
	() => {
		const element = (name: string) => (props: object) => {
			drawn(name, props);
			return null;
		};
		return { Image: element('Image'), TextInput: element('TextInput') };
	},
	{ virtual: true },
);

// The frame types follow the platform, which is the web here
const draw = (frame: unknown, props: object) => {
	const Frame = frame as ComponentType<object>;
	render(<Frame {...props} />);
	return drawn.mock.lastCall;
};

describe('A frame made from another on React Native', () => {
	it('keeps how its base fits a picture', () => {
		const Picture = styled(Image, { objectFit: 'cover' });

		expect(draw(styled(Picture, { opacity: 0.5 }), { src: 'cat.png' })).toEqual([
			'Image',
			expect.objectContaining({ src: 'cat.png', resizeMode: 'cover' }),
		]);
	});

	it('keeps what a text field does', () => {
		const onChange = jest.fn();
		const Field = styled(TextField, { opacity: 0.5 });
		const [element, props] = draw(styled(Field, { minWidth: 10 }), { type: 'email', onChange }) ?? [];

		expect(element).toBe('TextInput');
		expect(props).toMatchObject({ editable: true, keyboardType: 'email-address' });
		props.onChangeText('Ada');
		expect(onChange).toHaveBeenCalledWith('Ada');
	});
});
