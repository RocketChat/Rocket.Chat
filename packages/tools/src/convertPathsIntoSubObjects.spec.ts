import { convertPathsIntoSubObjects } from './convertPathsIntoSubObjects';

describe('convertPathsIntoSubObjects', () => {
	it('should return an empty object when given an empty object', () => {
		expect(convertPathsIntoSubObjects({})).toEqual({});
	});

	it('should convert flat paths into nested objects', () => {
		const input = {
			'a.b.c': 1,
			'a.b.d': 2,
			e: 3,
		};
		const expected = {
			a: {
				b: {
					c: 1,
					d: 2,
				},
			},
			e: 3,
		};

		expect(convertPathsIntoSubObjects(input)).toEqual(expected);
	});

	it('should preserve falsy values like 0, empty string, null, and false', () => {
		const input = {
			number: 0,
			emptyString: '',
			nullValue: null,
			booleanFalse: false,
			'nested.number': 0,
			'nested.emptyString': '',
			'nested.nullValue': null,
			'nested.booleanFalse': false,
		};
		const expected = {
			number: 0,
			emptyString: '',
			nullValue: null,
			booleanFalse: false,
			nested: {
				number: 0,
				emptyString: '',
				nullValue: null,
				booleanFalse: false,
			},
		};

		expect(convertPathsIntoSubObjects(input)).toEqual(expected);
	});

	it('should skip undefined values', () => {
		const input = {
			a: 1,
			'b.c': undefined,
			d: undefined,
		};
		const expected = {
			a: 1,
		};

		expect(convertPathsIntoSubObjects(input)).toEqual(expected);
	});

	it('should merge nested objects when paths overlap', () => {
		const input = {
			'a.b': { c: 1 },
			'a.b.d': 2,
		};
		const expected = {
			a: {
				b: {
					c: 1,
					d: 2,
				},
			},
		};

		expect(convertPathsIntoSubObjects(input)).toEqual(expected);
	});

	it('preserves an existing array when setting a nested field', () => {
		const input = { items: [{ name: 'A' }], 'items.0.active': true };

		expect(convertPathsIntoSubObjects(input)).toEqual({ items: [{ name: 'A', active: true }] });
	});

	it('keeps descendants when the parent path contains a scalar in either order', () => {
		expect(convertPathsIntoSubObjects({ 'a.b': 1, a: 42 })).toEqual({ a: { b: 1 } });
		expect(convertPathsIntoSubObjects({ a: 42, 'a.b': 1 })).toEqual({ a: { b: 1 } });
	});
});
