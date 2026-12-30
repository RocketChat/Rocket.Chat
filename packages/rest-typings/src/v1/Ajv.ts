import addFormats from 'ajv-formats';
import Ajv from 'ajv/dist/2020';

const ajv = new Ajv({
	coerceTypes: true,
	allowUnionTypes: true,
	code: { source: false },
	discriminator: true,
});

/** AJV instance for query param validation; coerces types (e.g. string "50" → number, "c" → ["c"]) for URL query strings. */
const ajvQuery = new Ajv({
	coerceTypes: 'array',
	allowUnionTypes: true,
	code: { source: false },
	discriminator: true,
});

// TODO: keep ajv extension here
addFormats(ajv);
addFormats(ajvQuery);

// `example` is an OpenAPI annotation, not a validation keyword — declaring it lets schemas carry
// their own documentation without tripping AJV's strict mode.
ajv.addVocabulary(['example']);
ajvQuery.addVocabulary(['example']);

ajv.addFormat('basic_email', /^[^@]+@[^@]+$/);
ajv.addFormat(
	'rfc_email',
	/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
);
ajv.addFormat('basic_phone_number', /^\+?[1-9]\d{1,14}$/);
ajvQuery.addFormat('basic_email', /^[^@]+@[^@]+$/);
ajvQuery.addFormat(
	'rfc_email',
	/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
);
ajvQuery.addFormat('basic_phone_number', /^\+?[1-9]\d{1,14}$/);
ajv.addKeyword({
	keyword: 'isNotEmpty',
	type: 'string',
	validate: (_schema: unknown, data: unknown): boolean => typeof data === 'string' && !!data.trim(),
});
ajvQuery.addKeyword({
	keyword: 'isNotEmpty',
	type: 'string',
	validate: (_schema: unknown, data: unknown): boolean => typeof data === 'string' && !!data.trim(),
});

// Strips whitespace from the property before it's checked against a `format`
ajv.addKeyword({
	keyword: 'transformStripWhitespaces',
	type: 'string',
	schemaType: 'boolean',
	modifying: true,
	before: 'format',
	validate: (schema, data, _parentSchema, dataCxt): boolean => {
		if (!schema || typeof data !== 'string' || !dataCxt?.parentData) {
			return true;
		}

		dataCxt.parentData[dataCxt.parentDataProperty] = data.replace(/\s+/g, '');

		return true;
	},
});
ajvQuery.addKeyword({
	keyword: 'transformStripWhitespaces',
	type: 'string',
	schemaType: 'boolean',
	modifying: true,
	before: 'format',
	validate: (schema, data, _parentSchema, dataCxt): boolean => {
		if (!schema || typeof data !== 'string' || !dataCxt?.parentData) {
			return true;
		}

		dataCxt.parentData[dataCxt.parentDataProperty] = data.replace(/\s+/g, '');

		return true;
	},
});
export { ajv, ajvQuery };

export const validateSuccessResponse = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

type BadRequestErrorResponse = {
	success: false;
	error?: unknown;
	errorType?: string;
	stack?: string;
	isClientSafe?: boolean;
	details?: string | object | object[];
};

export const BadRequestErrorResponseSchema = {
	$id: 'BadRequestError',
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		stack: { type: 'string' },
		error: { type: 'string' },
		errorType: { type: 'string' },
		isClientSafe: { type: 'boolean' },
		// `items` is empty on purpose: the spec requires the keyword on arrays, and the payload can
		// hold anything the endpoint chose to attach
		details: { anyOf: [{ type: 'string' }, { type: 'object' }, { type: 'array', items: {} }] },
	},
	required: ['success'],
	additionalProperties: false,
};

export const validateBadRequestErrorResponse = ajv.compile<BadRequestErrorResponse>(BadRequestErrorResponseSchema);

type UnauthorizedErrorResponse = {
	success: false;
	status?: string;
	message?: string;
	error?: string;
	errorType?: string;
};

const UnauthorizedErrorResponseSchema = {
	$id: 'UnauthorizedError',
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		status: { type: 'string' },
		message: { type: 'string' },
		error: { type: 'string' },
		errorType: { type: 'string' },
	},
	required: ['success'],
	additionalProperties: false,
};

export const validateUnauthorizedErrorResponse = ajv.compile<UnauthorizedErrorResponse>(UnauthorizedErrorResponseSchema);

type ForbiddenErrorResponse = {
	success: false;
	error: string;
	errorType: 'error-forbidden';
};

const ForbiddenErrorResponseSchema = {
	$id: 'ForbiddenError',
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
		errorType: { type: 'string', enum: ['error-forbidden'] },
	},
	required: ['success', 'error', 'errorType'],
	additionalProperties: false,
};

export const validateForbiddenErrorResponse = ajv.compile<ForbiddenErrorResponse>(ForbiddenErrorResponseSchema);

type NotFoundErrorResponse = {
	success: false;
	error: string;
};

const NotFoundErrorResponseSchema = {
	$id: 'NotFoundError',
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
	},
	required: ['success', 'error'],
};

export const validateNotFoundErrorResponse = ajv.compile<NotFoundErrorResponse>(NotFoundErrorResponseSchema);

type InternalErrorResponse = {
	success: false;
	error: string;
};

const InternalErrorResponseSchema = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
	},
	required: ['success', 'error'],
	additionalProperties: false,
};

export const validateInternalErrorResponse = ajv.compile<InternalErrorResponse>(InternalErrorResponseSchema);
