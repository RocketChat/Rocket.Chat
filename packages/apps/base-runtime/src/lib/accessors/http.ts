import type { IHttp, IHttpExtend, IHttpRequest, IHttpResponse } from '@rocket.chat/apps-engine/definition/accessors/IHttp';
import type { IPersistence } from '@rocket.chat/apps-engine/definition/accessors/IPersistence';
import type { IRead } from '@rocket.chat/apps-engine/definition/accessors/IRead';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import { bridgeCall } from '../bridges/bridgeCall';
import type * as Messenger from '../messenger';

type RequestMethod = 'get' | 'post' | 'put' | 'head' | 'delete' | 'patch';

export class Http implements IHttp {
	private httpExtender: IHttpExtend;

	private read: IRead;

	private persistence: IPersistence;

	private senderFn: typeof Messenger.sendRequest;

	constructor(read: IRead, persistence: IPersistence, httpExtender: IHttpExtend, senderFn: typeof Messenger.sendRequest) {
		this.read = read;
		this.persistence = persistence;
		this.httpExtender = httpExtender;
		this.senderFn = senderFn;
	}

	public get(url: string, options?: IHttpRequest): Promise<IHttpResponse> {
		return this._processHandler(url, 'get', options);
	}

	public put(url: string, options?: IHttpRequest): Promise<IHttpResponse> {
		return this._processHandler(url, 'put', options);
	}

	public post(url: string, options?: IHttpRequest): Promise<IHttpResponse> {
		return this._processHandler(url, 'post', options);
	}

	public del(url: string, options?: IHttpRequest): Promise<IHttpResponse> {
		return this._processHandler(url, 'delete', options);
	}

	public patch(url: string, options?: IHttpRequest): Promise<IHttpResponse> {
		return this._processHandler(url, 'patch', options);
	}

	private async _processHandler(url: string, method: RequestMethod, options?: IHttpRequest): Promise<IHttpResponse> {
		let request = options || {};
		const { maxResponseBytes, redirect, timeout } = request;

		if (typeof request.headers === 'undefined') {
			request.headers = {};
		}

		this.httpExtender.getDefaultHeaders().forEach((value: string, key: string) => {
			if (typeof request.headers?.[key] !== 'string') {
				request.headers[key] = value;
			}
		});

		if (typeof request.params === 'undefined') {
			request.params = {};
		}

		this.httpExtender.getDefaultParams().forEach((value: string, key: string) => {
			if (typeof request.params?.[key] !== 'string') {
				request.params[key] = value;
			}
		});

		for (const handler of this.httpExtender.getPreRequestHandlers()) {
			request = await handler.executePreHttpRequest(url, request, this.read, this.persistence);
		}

		// A handler may replace the whole request. Never silently downgrade a bounded call.
		if (maxResponseBytes !== undefined || redirect !== undefined) {
			if (request.maxResponseBytes !== maxResponseBytes || request.redirect !== redirect || request.timeout !== timeout) {
				throw new Error('invalid-bounded-request');
			}
			request = { ...request, maxResponseBytes, redirect, timeout };
		}

		// `appId` here is a field inside the payload object, not a top-level positional
		// param, so the host's `'APP_ID'` sentinel substitution cannot reach it - we send
		// the resolved id. See docs/proposals/apps-accessor-consolidation/base-runtime-app-id-exceptions.md (bucket C).
		let response = await bridgeCall(this.senderFn, 'getHttpBridge', 'doCall', {
			appId: AppObjectRegistry.get<string>('id'),
			method,
			url,
			request,
		});

		for (const handler of this.httpExtender.getPreResponseHandlers()) {
			response = await handler.executePreHttpResponse(response as IHttpResponse, this.read, this.persistence);
		}

		return response as IHttpResponse;
	}
}
