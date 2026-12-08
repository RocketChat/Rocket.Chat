import { pickWebAttributes } from './pickWebAttributes';

describe('pickWebAttributes', () => {
	it('keeps the attributes and handlers of a field', () => {
		const onInput = jest.fn();

		expect(pickWebAttributes({ name: 'field', maxLength: 4, onInput })).toEqual({ name: 'field', maxLength: 4, onInput });
	});

	it('withholds the class name, the style and the children', () => {
		expect(pickWebAttributes({ className: 'a', style: { color: 'red' }, children: 'b', id: 'c' })).toEqual({ id: 'c' });
	});
});
