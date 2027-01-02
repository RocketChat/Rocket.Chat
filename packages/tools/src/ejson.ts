function fromEJSONValue(val: unknown): unknown {
	if (val === null || typeof val !== 'object') return val;
	if (Array.isArray(val)) {
		for (let i = 0; i < val.length; i++) val[i] = fromEJSONValue(val[i]);
		return val;
	}
	const obj = val as Record<string, unknown>;
	// oxlint-disable-next-line guard-for-in -- JSON.parse output has no inherited enumerable properties
	for (const k in obj) {
		if (k.charCodeAt(0) === 36) return fromEJSONValueCold(obj);
		break;
	}
	// oxlint-disable-next-line guard-for-in -- JSON.parse output has no inherited enumerable properties
	for (const k in obj) obj[k] = fromEJSONValue(obj[k]);
	return obj;
}

function fromEJSONValueCold(obj: Record<string, unknown>): unknown {
	const keys = Object.keys(obj);
	const len = keys.length;
	if (len === 1) {
		const k = keys[0];
		if (k === '$date') return new Date(obj.$date as number);
		if (k === '$InfNaN') {
			const s = obj.$InfNaN;
			if (s === 0) return NaN;
			return s === 1 ? Infinity : -Infinity;
		}
		if (k === '$binary' && typeof obj.$binary === 'string') return Buffer.from(obj.$binary, 'base64');
		if (k === '$escape') {
			const inner = obj.$escape as Record<string, unknown>;
			const result: Record<string, unknown> = {};
			for (const ik of Object.keys(inner)) {
				Object.defineProperty(result, ik, { value: fromEJSONValue(inner[ik]), writable: true, enumerable: true, configurable: true });
			}
			return result;
		}
	}
	if (len === 2 && '$regexp' in obj && '$flags' in obj) {
		return new RegExp(obj.$regexp as string, obj.$flags as string);
	}
	for (const k of keys) obj[k] = fromEJSONValue(obj[k]);
	return obj;
}

function toEJSONValue(val: unknown): unknown {
	if (val === null || val === undefined) return val;
	if (typeof val === 'number') {
		if (Number.isNaN(val)) return { $InfNaN: 0 };
		if (val === Infinity) return { $InfNaN: 1 };
		if (val === -Infinity) return { $InfNaN: -1 };
		return val;
	}
	if (typeof val !== 'object') return val;
	if (val instanceof Date) return { $date: val.getTime() };
	if (val instanceof RegExp) return { $regexp: val.source, $flags: val.flags };
	if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
		return { $binary: Buffer.from(val).toString('base64') };
	}
	if (Array.isArray(val)) {
		const len = val.length;
		const arr = new Array(len);
		for (let i = 0; i < len; i++) arr[i] = toEJSONValue(val[i]);
		return arr;
	}
	const obj = val as Record<string, unknown>;
	const out: Record<string, unknown> = {};
	let allDollar = true;
	let keyCount = 0;
	// oxlint-disable-next-line guard-for-in -- plain objects from application code, no inherited enumerable properties
	for (const k in obj) {
		keyCount++;
		out[k] = toEJSONValue(obj[k]);
		if (k.charCodeAt(0) !== 36) allDollar = false;
	}
	if (keyCount > 0 && allDollar) return { $escape: out };
	return out;
}

export function ejsonStringify(obj: unknown): string {
	return JSON.stringify(toEJSONValue(obj));
}

export function ejsonParse(str: string): unknown {
	return fromEJSONValue(JSON.parse(str));
}

const rejectProtoKey = (key: string, value: unknown): unknown => {
	if (key === '__proto__') {
		throw new SyntaxError('The key "__proto__" is not allowed in a request');
	}
	return value;
};

export function jsonParseRequest(input: string): unknown {
	const text = String(input);
	return text.includes('__proto__') || text.includes('\\u') ? JSON.parse(text, rejectProtoKey) : JSON.parse(text);
}

export function ejsonParseRequest(str: string): unknown {
	return fromEJSONValue(jsonParseRequest(str));
}
