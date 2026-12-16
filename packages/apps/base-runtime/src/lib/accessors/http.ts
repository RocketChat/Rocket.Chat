import type {
	IHttp,
	IHttpExtend,
	IHttpRequest,
	IHttpResponse,
	RequestMethod as HttpRequestMethod,
} from '@rocket.chat/apps-engine/definition/accessors/IHttp';
import type { IPersistence } from '@rocket.chat/apps-engine/definition/accessors/IPersistence';
import type { IRead } from '@rocket.chat/apps-engine/definition/accessors/IRead';

import type { HostClient } from '../host';

type RequestMethod = 'get' | 'post' | 'put' | 'head' | 'delete' | 'patch';

export class Http implements IHttp {
	private httpExtender: IHttpExtend;

	private read: IRead;

	private persistence: IPersistence;

	private host: HostClient;

	constructor(read: IRead, persistence: IPersistence, httpExtender: IHttpExtend, host: HostClient) {
		this.read = read;
		this.persistence = persistence;
		this.httpExtender = httpExtender;
		this.host = host;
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

		let response = await this.host.request('http.call', { info: { method: method as HttpRequestMethod, url, request } });

		for (const handler of this.httpExtender.getPreResponseHandlers()) {
			response = await handler.executePreHttpResponse(response as IHttpResponse, this.read, this.persistence);
		}

		return response as IHttpResponse;
	}
}
