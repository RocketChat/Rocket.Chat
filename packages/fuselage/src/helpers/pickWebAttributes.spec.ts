import { pickWebAttributes } from './pickWebAttributes.js';

describe('pickWebAttributes', () => {
	it('keeps the attributes and handlers of a field', () => {
		const onInput = jest.fn();

		expect(pickWebAttributes({ name: 'field', maxLength: 4, onInput })).toEqual({ name: 'field', maxLength: 4, onInput });
	});

	it('withholds the class name, the style and the children', () => {
		expect(pickWebAttributes({ className: 'a', style: { color: 'red' }, children: 'b', id: 'c' })).toEqual({ id: 'c' });
	});

	it('renders the contract testID as data-testid, unless the consumer set data-testid', () => {
		expect(pickWebAttributes({ testID: 'a', id: 'b' })).toEqual({ 'data-testid': 'a', 'id': 'b' });
		expect(pickWebAttributes({ 'testID': 'a', 'data-testid': 'c' })).toEqual({ 'data-testid': 'c' });
	});

	it('withholds onPress, which is not a DOM handler', () => {
		expect(pickWebAttributes({ onPress: jest.fn(), id: 'b' })).toEqual({ id: 'b' });
	});
});
