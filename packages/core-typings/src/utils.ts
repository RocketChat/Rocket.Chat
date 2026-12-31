import * as z from 'zod';

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<T>;

export type ExtractKeys<T, K extends keyof T, U> = T[K] extends U ? K : never;

export type ValueOf<T> = T[keyof T];

export type UnionToIntersection<T> = (T extends any ? (x: T) => void : never) extends (x: infer U) => void ? U : never;

// `T extends any` is a trick to apply a operator to each member of a union
export type KeyOfEach<T> = T extends any ? keyof T : never;

/**
 * Use AtLeast when you don't care if you received a partial or full object, as long as the specified attributes are loaded
 * Attributes defined as optional will continue to be optional.
 */
export type AtLeast<T, K extends keyof T> = Partial<T> & Pick<T, K>;

/**
 * Use RequiredField when you want a full object with specific optional fields no longer being optional.
 */
export type RequiredField<T, K extends keyof T> = T & Required<Pick<T, K>>;

export type DeepWritable<T> = T extends (...args: any) => any
	? T
	: {
			-readonly [P in keyof T]: DeepWritable<T[P]>;
		};

export type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

export type DeepPartial<T> = {
	[P in keyof T]?: T[P] extends (infer U)[] | undefined
		? DeepPartial<U>[]
		: T[P] extends Date | undefined
			? T[P]
			: T[P] extends object | undefined
				? DeepPartial<T[P]>
				: T[P];
};

export const isNotUndefined = <T>(value: T | undefined): value is T => value !== undefined;

declare const __brand: unique symbol;
type Brand<B> = { [__brand]: B };
export type Branded<T, B> = T & Brand<B>;

type SerializablePrimitive = boolean | number | string | null;

type UnserializablePrimitive = bigint | symbol | undefined;

type CustomSerializable<T> = {
	toJSON(key: string): T;
};

/**
 * The type of a value that was serialized via `JSON.stringify` and then deserialized via `JSON.parse`.
 */
export type Serialized<T> =
	T extends CustomSerializable<infer U>
		? Serialized<U>
		: T extends [any, ...any] // is T a tuple?
			? { [K in keyof T]: T[K] extends UnserializablePrimitive ? null : Serialized<T[K]> }
			: T extends any[]
				? Serialized<T[number]>[]
				: T extends object
					? { [K in keyof T]: Serialized<T[K]> }
					: T extends SerializablePrimitive
						? T
						: T extends UnserializablePrimitive
							? undefined
							: null;

/** For a required key whose type admits `undefined`: the key may be left out, as the TypeScript type allows. */
export const keyMayBeMissing = <T extends z.ZodType>(schema: T): T => schema.optional() as unknown as T;

export const JsonWebKeySchema = z.object({
	alg: z.string().optional(),
	crv: z.string().optional(),
	d: z.string().optional(),
	dp: z.string().optional(),
	dq: z.string().optional(),
	e: z.string().optional(),
	ext: z.boolean().optional(),
	k: z.string().optional(),
	key_ops: z.array(z.string()).optional(),
	kty: z.string().optional(),
	n: z.string().optional(),
	oth: z.array(z.object({ d: z.string().optional(), r: z.string().optional(), t: z.string().optional() })).optional(),
	p: z.string().optional(),
	q: z.string().optional(),
	qi: z.string().optional(),
	use: z.string().optional(),
	x: z.string().optional(),
	y: z.string().optional(),
}) satisfies z.ZodType<JsonWebKey>;

export const TimestampSchema = z.codec(z.iso.datetime(), z.date(), {
	encode: (date) => date.toISOString(),
	decode: (str) => new Date(str),
});
