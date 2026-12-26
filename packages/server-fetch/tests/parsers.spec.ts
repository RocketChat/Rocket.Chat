import { Headers } from 'node-fetch';

import { parseRequestOptions } from '../src/parsers';

describe('parseRequestOptions', () => {
	it.each([
		['standard header', { 'Content-Type': 'application/x-www-form-urlencoded' }],
		['header with charset', { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }],
		['uppercase media type with charset', { 'Content-Type': 'APPLICATION/X-WWW-FORM-URLENCODED; charset=UTF-8' }],
		['media type with whitespace', { 'Content-Type': 'application/x-www-form-urlencoded ; charset=UTF-8' }],
		['lowercase header', { 'content-type': 'application/x-www-form-urlencoded' }],
		['uppercase header', { 'CONTENT-TYPE': 'application/x-www-form-urlencoded' }],
		['Headers instance', new Headers({ 'Content-Type': 'application/x-www-form-urlencoded' })],
		['header tuples', [['Content-Type', 'application/x-www-form-urlencoded']] as [string, string][]],
	])('preserves URL-encoded body with %s', (_name, headers) => {
		const body = new URLSearchParams({ name: 'test' });

		const result = parseRequestOptions({
			method: 'POST',
			headers,
			body,
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe(body);
	});
});

describe('parseRequestOptions compatibility', () => {
	it('preserves JSON serialization for objects with parameterized form headers', () => {
		const result = parseRequestOptions({
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
			},
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe('{"name":"test"}');
		expect(new Headers(result?.headers).get('content-type')).toBe('application/json');
	});

	it('serializes an object as JSON with a bare form content type in Headers', () => {
		const result = parseRequestOptions({
			method: 'POST',
			headers: new Headers({ 'Content-Type': 'application/x-www-form-urlencoded', 'X-Custom-Header': 'test' }),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe('{"name":"test"}');
		const headers = new Headers(result?.headers);
		expect(headers.get('content-type')).toBe('application/json');
		expect(headers.get('x-custom-header')).toBe('test');
	});

	it('serializes an array as JSON with a parameterized form content type', () => {
		const result = parseRequestOptions({
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: [{ name: 'test' }],
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe('[{"name":"test"}]');
		expect(new Headers(result?.headers).get('content-type')).toBe('application/json');
	});

	it('serializes JSON objects', () => {
		const result = parseRequestOptions({
			method: 'POST',
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe('{"name":"test"}');
		expect(new Headers(result?.headers).get('content-type')).toBe('application/json');
	});

	it('preserves binary request bodies', () => {
		const body = Buffer.from('binary data');

		const result = parseRequestOptions({
			method: 'POST',
			body,
			ignoreSsrfValidation: true,
		});

		expect(result?.body).toBe(body);
	});

	it('preserves existing custom headers when serializing JSON', () => {
		const result = parseRequestOptions({
			method: 'POST',
			headers: new Headers({ 'X-Custom-Header': 'test' }),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		expect(new Headers(result?.headers).get('x-custom-header')).toBe('test');
		expect(new Headers(result?.headers).get('content-type')).toBe('application/json');
	});
});
