import { ajvQuery } from '../v1/Ajv.js';

type OpenAPIJSONEndpoint = { withUndocumented?: boolean };

const OpenAPIJSONEndpointSchema = {
	type: 'object',
	properties: {
		withUndocumented: {
			type: 'boolean',
			nullable: true,
			description: 'Set to `true` to also include the endpoints tagged `Missing Documentation`, which are left out by default.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isOpenAPIJSONEndpoint = ajvQuery.compile<OpenAPIJSONEndpoint>(OpenAPIJSONEndpointSchema);

export interface DefaultEndpoints {
	'/info': {
		GET: () =>
			| {
					info: {
						build: {
							arch: string;
							cpus: number;
							date: string;
							freeMemory: number;
							nodeVersion: string;
							osRelease: string;
							platform: string;
							totalMemory: number;
						};
						commit: {
							author?: string;
							branch?: string;
							date?: string;
							hash?: string;
							subject?: string;
							tag?: string;
						};
						marketplaceApiVersion: string;
						version: string;
						tag?: string;
						branch?: string;
					};
			  }
			| {
					version: string | undefined;
			  };
	};
	'/docs/json': {
		GET: (params: OpenAPIJSONEndpoint) => {
			openapi: string;
			info: {
				title: string;
				description: string;
				version: string;
			};
			servers: {
				url: string;
			}[];
			components: {
				securitySchemes: {
					userId: {
						type: string;
						in: string;
						name: string;
					};
					authToken: {
						type: string;
						in: string;
						name: string;
					};
				};
				schemas: unknown;
			};
			paths: Record<string, Record<string, unknown>>;
			/** The plain OpenAPI document: it is NOT wrapped in the `{ success: true }` envelope */
			success?: never;
		};
	};
}
