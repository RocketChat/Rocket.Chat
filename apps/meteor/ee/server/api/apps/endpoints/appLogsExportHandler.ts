import type { IUser } from '@rocket.chat/core-typings';
import { ajv, isAppLogsExportProps } from '@rocket.chat/rest-typings';
import { parseCookie } from 'cookie';
import { json2csv } from 'json-2-csv';

import { APIClass } from '../../../../../server/api/ApiClass';
import type { APIActionContext } from '../../../../../server/api/router';
import type { AppsRestApi } from '../rest';
import { makeAppLogsQuery } from './lib/makeAppLogsQuery';

const isErrorResponse = ajv.compile<{
	success: false;
	error: string;
}>({
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [false],
		},
		error: {
			type: 'string',
		},
	},
});

class ExportHandlerAPI extends APIClass {
	public override async authenticatedRoute(routeContext: APIActionContext): Promise<IUser | null> {
		const { rc_uid, rc_token } = parseCookie(routeContext.request.headers.get('cookie') || '');

		if (rc_uid) {
			routeContext.request.headers.set('x-user-id', rc_uid);
		}

		if (rc_token) {
			routeContext.request.headers.set('x-auth-token', rc_token);
		}

		return super.authenticatedRoute(routeContext);
	}
}

const adhocApi = new ExportHandlerAPI({
	useDefaultAuth: false,
	prettyJson: process.env.NODE_ENV !== 'development',
});

export const registerAppLogsExportHandler = ({ api, _manager, _orch }: AppsRestApi) => {
	adhocApi.get(
		':id/export-logs',
		{
			summary: 'Export App Logs',
			tags: ['Apps'],
			parameterDescriptions: {
				count: 'Maximum number of log entries to export; defaults to 100 and is capped at 2000.',
				endDate: 'Only exports logs updated up to this ISO 8601 date and time; must be later than `startDate`.',
				id: 'ID of the app whose logs are exported.',
				instanceId: 'Only exports logs recorded by this server instance.',
				logLevel:
					'Verbosity of the entries to include: `0` for errors only, `1` to add warning, info and log entries, `2` to also add debug and success entries.',
				method: 'Only exports logs produced by this app method.',
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_updatedAt": -1}` (the default).',
				startDate: 'Only exports logs updated since this ISO 8601 date and time.',
				type: 'File format of the export, either `json` or `csv`.',
			},
			authRequired: true,
			permissionsRequired: ['manage-apps'],
			query: isAppLogsExportProps,
			response: {
				200: ajv.compile({
					type: 'object',
					properties: {
						body: {
							type: 'string',
							format: 'binary',
							description: 'The content of the exported logs file, either in JSON or CSV format.',
						},
					},
				}),
				400: isErrorResponse,
				401: isErrorResponse,
				404: isErrorResponse,
			},
		},

		async function () {
			const proxiedApp = _manager.getOneById(this.urlParams.id);

			if (!proxiedApp) {
				return api.notFound(`No App found by the id of: ${this.urlParams.id}`);
			}

			let count = 100;

			if (this.queryParams.count !== undefined && this.queryParams.count !== null) {
				count = parseInt(String(this.queryParams.count || 100));
			}

			const { sort } = await this.parseJsonQuery();

			const options = {
				sort: sort || { _updatedAt: -1 },
				skip: 0,
				limit: Math.min(count, 2000),
			};

			let query: ReturnType<typeof makeAppLogsQuery>;

			try {
				query = makeAppLogsQuery({ appId: this.urlParams.id, ...this.queryParams });
			} catch (error) {
				return api.failure({ error: error instanceof Error ? error.message : 'Unknown error' });
			}

			const result = await _orch.getLogStorage().find(query, options);

			if (!result.length) {
				return api.failure({ error: 'No logs found for the specified criteria' });
			}

			let fileContent: Buffer;
			let filename: string;
			const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

			if (this.queryParams.type === 'json') {
				fileContent = Buffer.from(JSON.stringify(result, null, 2), 'utf8');
				filename = `app-logs-${this.urlParams.id}-${timestamp}.json`;
			} else {
				fileContent = Buffer.from(json2csv(result, { expandArrayObjects: true }), 'utf8');
				filename = `app-logs-${this.urlParams.id}-${timestamp}.csv`;
			}

			return {
				body: fileContent,
				statusCode: 200,
				headers: {
					// 'application/json' here creates problems down the line with the router
					'Content-Type': 'text/plain',
					'Content-Disposition': `attachment; filename="${filename}"`,
					'Content-Length': fileContent.length.toString(),
				},
			};
		},
	);

	api.router.use(adhocApi.router);
};
