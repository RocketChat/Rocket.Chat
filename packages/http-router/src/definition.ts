import type { LicenseModule } from '@rocket.chat/core-typings';
import type { ValidateFunction } from 'ajv';

import type { OpenAPIDocumentation } from './openapi.js';

type Range<N extends number, Result extends number[] = []> = Result['length'] extends N
	? Result[number]
	: Range<N, [...Result, Result['length']]>;

export type SuccessStatusCodes = Exclude<Range<208>, Range<200>>;

export type RedirectStatusCodes = Exclude<Range<308>, Range<300>>;

export type AuthorizationStatusCodes = Exclude<Range<451>, Range<400>>;

export type ErrorStatusCodes = Exclude<Exclude<Range<511>, Range<500>>, 509>;

type HTTPStatusCodes = SuccessStatusCodes | RedirectStatusCodes | AuthorizationStatusCodes | ErrorStatusCodes;

export type ResponseSchema<T extends TypedOptions> = {
	[K in keyof T['response']]: K extends HTTPStatusCodes
		? {
				statusCode: K;
				body: Parameters<NonNullable<T['response'][K]>>[0];
				headers?: Record<string, string>;
			}
		: never;
}[keyof T['response']];

export type TypedResponse = {
	statusCode?: number;
	body: any;
	headers?: Record<string, string>;
};

export type TypedOptions = {
	response: {
		[K in HTTPStatusCodes]?: ValidateFunction;
	};
	query?: ValidateFunction;
	body?: ValidateFunction;
	tags?: readonly string[];
	typed?: boolean;
	license?: LicenseModule[];
	licenseRequired?: boolean;
	authRequired?: boolean;
} & OpenAPIDocumentation;
