import { ejsonStringify, ejsonParse, ejsonParseRequest } from './ejson';

describe('ejsonStringify', () => {
	it('serializes plain objects', () => {
		expect(ejsonStringify({ a: 1, b: 'hello' })).toBe('{"a":1,"b":"hello"}');
	});

	it('serializes Date as $date', () => {
		const d = new Date(1700000000000);
		expect(JSON.parse(ejsonStringify(d))).toEqual({ $date: 1700000000000 });
	});

	it('serializes nested Date inside object', () => {
		const obj = { ts: new Date(1700000000000), text: 'msg' };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ ts: { $date: 1700000000000 }, text: 'msg' });
	});

	it('serializes RegExp as $regexp/$flags', () => {
		const r = /foo/gi;
		expect(JSON.parse(ejsonStringify(r))).toEqual({ $regexp: 'foo', $flags: 'gi' });
	});

	it('serializes NaN as $InfNaN: 0', () => {
		expect(JSON.parse(ejsonStringify(NaN))).toEqual({ $InfNaN: 0 });
	});

	it('serializes Infinity as $InfNaN: 1', () => {
		expect(JSON.parse(ejsonStringify(Infinity))).toEqual({ $InfNaN: 1 });
	});

	it('serializes -Infinity as $InfNaN: -1', () => {
		expect(JSON.parse(ejsonStringify(-Infinity))).toEqual({ $InfNaN: -1 });
	});

	it('serializes Buffer as $binary', () => {
		const buf = Buffer.from('hello');
		expect(JSON.parse(ejsonStringify(buf))).toEqual({ $binary: buf.toString('base64') });
	});

	it('serializes Uint8Array as $binary', () => {
		const arr = new Uint8Array([1, 2, 3]);
		expect(JSON.parse(ejsonStringify(arr))).toEqual({ $binary: Buffer.from(arr).toString('base64') });
	});

	it('wraps $-prefixed keys that collide with EJSON tags in $escape', () => {
		const obj = { $date: 'not a real date' };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ $escape: { $date: 'not a real date' } });
	});

	it('wraps $regexp/$flags collision in $escape', () => {
		const obj = { $regexp: 'pattern', $flags: 'gi' };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ $escape: { $regexp: 'pattern', $flags: 'gi' } });
	});

	it('escapes objects where all keys start with $', () => {
		const obj = { $customField: 42 };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ $escape: { $customField: 42 } });
	});

	it('does not escape objects with mixed $ and non-$ keys', () => {
		const obj = { $customField: 42, normalKey: 'val' };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ $customField: 42, normalKey: 'val' });
	});

	it('wraps $type/$value in $escape', () => {
		const obj = { $type: 'custom', $value: 'data' };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ $escape: { $type: 'custom', $value: 'data' } });
	});

	it('serializes arrays', () => {
		expect(ejsonStringify([1, 'a', null])).toBe('[1,"a",null]');
	});

	it('serializes arrays with typed values', () => {
		const arr = [new Date(1000), /x/i];
		const parsed = JSON.parse(ejsonStringify(arr));
		expect(parsed).toEqual([{ $date: 1000 }, { $regexp: 'x', $flags: 'i' }]);
	});

	it('serializes null and undefined', () => {
		expect(ejsonStringify(null)).toBe('null');
		expect(ejsonStringify(undefined)).toBeUndefined();
	});

	it('serializes nested objects', () => {
		const obj = { a: { b: { c: new Date(5000) } } };
		expect(JSON.parse(ejsonStringify(obj))).toEqual({ a: { b: { c: { $date: 5000 } } } });
	});
});

describe('ejsonParse', () => {
	it('parses plain objects', () => {
		expect(ejsonParse('{"a":1,"b":"hello"}')).toEqual({ a: 1, b: 'hello' });
	});

	it('parses $date into Date', () => {
		const result = ejsonParse('{"$date":1700000000000}');
		expect(result).toBeInstanceOf(Date);
		expect((result as Date).getTime()).toBe(1700000000000);
	});

	it('parses nested $date', () => {
		const result = ejsonParse('{"ts":{"$date":1700000000000},"text":"msg"}') as any;
		expect(result.ts).toBeInstanceOf(Date);
		expect(result.ts.getTime()).toBe(1700000000000);
		expect(result.text).toBe('msg');
	});

	it('parses $regexp/$flags into RegExp', () => {
		const result = ejsonParse('{"$regexp":"foo","$flags":"gi"}');
		expect(result).toBeInstanceOf(RegExp);
		expect((result as RegExp).source).toBe('foo');
		expect((result as RegExp).flags).toBe('gi');
	});

	it('parses $InfNaN: 0 into NaN', () => {
		expect(ejsonParse('{"$InfNaN":0}')).toBeNaN();
	});

	it('parses $InfNaN: 1 into Infinity', () => {
		expect(ejsonParse('{"$InfNaN":1}')).toBe(Infinity);
	});

	it('parses $InfNaN: -1 into -Infinity', () => {
		expect(ejsonParse('{"$InfNaN":-1}')).toBe(-Infinity);
	});

	it.each(['{"$binary":{"length":3}}', '{"$binary":[1,2]}', '{"$binary":3}', '{"$binary":null}'])(
		'keeps %s as a plain object, since its value is not a string',
		(text) => {
			expect(ejsonParse(text)).toEqual(JSON.parse(text));
		},
	);

	it('parses $binary into Buffer', () => {
		const b64 = Buffer.from('hello').toString('base64');
		const result = ejsonParse(`{"$binary":"${b64}"}`);
		expect(Buffer.isBuffer(result)).toBe(true);
		expect((result as Buffer).toString()).toBe('hello');
	});

	it('unwraps $escape preserving root keys while processing values', () => {
		const result = ejsonParse('{"$escape":{"$date":"not a real date"}}') as any;
		expect(result).toEqual({ $date: 'not a real date' });
	});

	it('unwraps $escape and processes nested EJSON in values', () => {
		const result = ejsonParse('{"$escape":{"$myKey":{"$date":1700000000000}}}') as any;
		expect(result.$myKey).toBeInstanceOf(Date);
		expect(result.$myKey.getTime()).toBe(1700000000000);
	});

	it('unwraps $escape preserving __proto__ as own property', () => {
		const result = ejsonParse('{"$escape":{"__proto__":{"flag":true},"$date":0}}') as any;
		expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(true);
		expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
	});

	it('unwraps $escape with non-EJSON $-key to plain object', () => {
		const result = ejsonParse('{"$escape":{"$customField":42}}') as any;
		expect(result).toEqual({ $customField: 42 });
	});

	it('parses arrays with typed values', () => {
		const result = ejsonParse('[{"$date":1000},{"$regexp":"x","$flags":"i"}]') as any[];
		expect(result[0]).toBeInstanceOf(Date);
		expect(result[1]).toBeInstanceOf(RegExp);
	});

	it('parses deeply nested structures', () => {
		const result = ejsonParse('{"a":{"b":{"c":{"$date":5000}}}}') as any;
		expect(result.a.b.c).toBeInstanceOf(Date);
		expect(result.a.b.c.getTime()).toBe(5000);
	});
});

describe('roundtrip', () => {
	it('roundtrips plain object', () => {
		const obj = { msg: 'added', collection: 'users', id: 'abc', fields: { name: 'Alice', age: 30 } };
		expect(ejsonParse(ejsonStringify(obj))).toEqual(obj);
	});

	it('roundtrips Date', () => {
		const d = new Date(1700000000000);
		const result = ejsonParse(ejsonStringify(d));
		expect(result).toBeInstanceOf(Date);
		expect((result as Date).getTime()).toBe(d.getTime());
	});

	it('roundtrips RegExp', () => {
		const r = /test\d+/gi;
		const result = ejsonParse(ejsonStringify(r));
		expect(result).toBeInstanceOf(RegExp);
		expect((result as RegExp).source).toBe(r.source);
		expect((result as RegExp).flags).toBe(r.flags);
	});

	it('roundtrips NaN, Infinity, -Infinity', () => {
		expect(ejsonParse(ejsonStringify(NaN))).toBeNaN();
		expect(ejsonParse(ejsonStringify(Infinity))).toBe(Infinity);
		expect(ejsonParse(ejsonStringify(-Infinity))).toBe(-Infinity);
	});

	it('roundtrips Buffer', () => {
		const buf = Buffer.from([0, 1, 2, 255]);
		const result = ejsonParse(ejsonStringify(buf));
		expect(Buffer.isBuffer(result)).toBe(true);
		expect(result).toEqual(buf);
	});

	it('roundtrips $-keyed non-EJSON tag via $escape', () => {
		const obj = { $customField: 42 };
		const result = ejsonParse(ejsonStringify(obj));
		expect(result).toEqual(obj);
	});

	it('roundtrips $type/$value via $escape', () => {
		const obj = { $type: 'custom', $value: 'data' };
		expect(ejsonParse(ejsonStringify(obj))).toEqual(obj);
	});

	it('roundtrips DDP-shaped message with dates', () => {
		const msg = {
			msg: 'changed',
			collection: 'messages',
			id: 'msgId123',
			fields: {
				text: 'Hello world',
				ts: new Date(1700000000000),
				editedAt: new Date(1700000001000),
				u: { _id: 'userId', username: 'alice' },
			},
		};
		const result = ejsonParse(ejsonStringify(msg)) as typeof msg;
		expect(result.fields.ts).toBeInstanceOf(Date);
		expect(result.fields.ts.getTime()).toBe(1700000000000);
		expect(result.fields.editedAt).toBeInstanceOf(Date);
		expect(result.fields.text).toBe('Hello world');
		expect(result.fields.u).toEqual({ _id: 'userId', username: 'alice' });
	});
});

describe('ejsonParseRequest', () => {
	it.each([
		'{"__proto__":{}}',
		'{"a":[{"b":{"__proto__":{}}}]}',
		'{"\\u005f\\u005fproto__":1}',
		'{"__pro\\u0074o__":1}',
		'{"$escape":{"__proto__":1}}',
	])('rejects the __proto__ key in %s', (text) => {
		expect(() => ejsonParseRequest(text)).toThrow('__proto__');
	});

	it('rejects the key when the input is not a string', () => {
		expect(() => ejsonParseRequest(['{"__proto__":1}'] as unknown as string)).toThrow('__proto__');
	});

	it('parses __proto__ as a value, escapes and extended values', () => {
		expect(ejsonParseRequest('{"msg":"__proto__ \\u00e9","at":{"$date":0}}')).toEqual({ msg: '__proto__ é', at: new Date(0) });
	});
});
