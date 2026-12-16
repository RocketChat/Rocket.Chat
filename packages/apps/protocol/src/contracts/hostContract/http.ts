import type { IHttpRequest, IHttpResponse, RequestMethod } from '@rocket.chat/apps-engine/definition/accessors';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const METHODS = ['get', 'post', 'put', 'delete', 'head', 'options', 'patch'];

const method = z.custom<RequestMethod>((value) => typeof value === 'string' && METHODS.includes(value));

/** The request the app built, checked on being an object: the host reads its fields as they come. */
const requestShape = shaped<IHttpRequest>()({});

/** The outbound HTTP call of an app. The caller is the app of the connection, so the info names no app. */
export const http = {
	call: request({
		input: z.strictObject({ info: z.strictObject({ method, url: z.string(), request: requestShape }) }),
		output: type<IHttpResponse | undefined>(),
	}),
};
