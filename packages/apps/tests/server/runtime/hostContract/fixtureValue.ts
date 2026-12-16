/**
 * Turns a value into JSON that keeps what `assert.deepStrictEqual` compares and plain JSON drops:
 * `undefined` members, dates, bytes, functions, non-finite numbers and the class of each object.
 */
export const toFixtureValue = (value: unknown): unknown => {
	if (value === undefined) {
		return { $undefined: true };
	}

	if (typeof value === 'number' && !Number.isFinite(value)) {
		return { $number: String(value) };
	}

	if (typeof value === 'function') {
		return { $function: true };
	}

	if (value === null || typeof value !== 'object') {
		return value;
	}

	if (value instanceof Date) {
		return { $date: value.toISOString() };
	}

	if (ArrayBuffer.isView(value)) {
		return { $bytes: Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64'), $class: value.constructor.name };
	}

	if (Array.isArray(value)) {
		return value.map(toFixtureValue);
	}

	const members = Object.fromEntries(Object.entries(value).map(([key, member]) => [key, toFixtureValue(member)]));
	const prototype = Object.getPrototypeOf(value);

	if (prototype === Object.prototype || prototype === null) {
		return members;
	}

	return { $class: (prototype as { constructor?: { name?: string } }).constructor?.name, $members: members };
};
