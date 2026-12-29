import { InstanceStatus } from '@rocket.chat/models';
import { ajv, validateUnauthorizedErrorResponse, validateForbiddenErrorResponse } from '@rocket.chat/rest-typings';

import { isRunningMs } from '../../lib/isRunningMs';
import { API } from '../api';
import { getInstanceList } from '../lib/getInstanceList';

const getConnections = (() => {
	if (isRunningMs()) {
		return () => [];
	}

	return () => getInstanceList();
})();

API.v1.get(
	'instances.get',
	{
		summary: 'Get Instances',
		tags: ['Instances'],
		description: 'Get the instances running for the workspace. Permission required: `view-statistics`',
		examples: {
			response: {
				200: {
					'Get Instances': {
						value: {
							instances: [
								{
									address: 'localhost',
									currentStatus: {
										connected: true,
										lastHeartbeatTime: 16,
										local: true,
									},
									instanceRecord: {
										_id: '871f8be4-5fdb-45a8-868f-8d3e28a39148',
										_createdAt: '2024-05-22T11:14:11.845Z',
										_updatedAt: '2024-07-05T02:55:40.526Z',
										extraInformation: {
											host: 'localhost',
											port: '3000',
											tcpPort: 46443,
											os: {
												type: 'Linux',
												platform: 'linux',
												arch: 'x64',
												release: '5.10.165-143.735.amzn2.x86_64',
												uptime: 8455403.28,
												loadavg: [0.41, 0.17, 0.15],
												totalmem: 4110323712,
												freemem: 198479872,
												cpus: 2,
											},
											nodeVersion: 'v14.21.3',
											conns: 1,
										},
										name: 'rocket.chat',
										pid: 1,
									},
									broadcastAuth: true,
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['view-statistics'],
		response: {
			200: ajv.compile<{
				instances: {
					address?: string;
					currentStatus: {
						connected: boolean;
						lastHeartbeatTime?: number;
						local?: boolean;
					};
					instanceRecord: object;
					broadcastAuth: boolean;
				}[];
				success: true;
			}>({
				type: 'object',
				properties: {
					instances: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								address: { type: 'string' },
								currentStatus: {
									type: 'object',
									properties: {
										connected: { type: 'boolean' },
										lastHeartbeatTime: { type: 'number' },
										local: { type: 'boolean' },
									},
									required: ['connected'],
								},
								instanceRecord: { type: 'object' },
								broadcastAuth: { type: 'boolean' },
							},
							required: ['currentStatus', 'instanceRecord', 'broadcastAuth'],
						},
					},
					success: {
						type: 'boolean',
						enum: [true],
					},
				},
				required: ['instances', 'success'],
				additionalProperties: false,
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const instanceRecords = await InstanceStatus.find().toArray();

		const connections = await getConnections();

		const result = instanceRecords.map((instanceRecord) => {
			const connection = connections.find((c) => c.id === instanceRecord._id);

			return {
				address: connection?.ipList[0],
				currentStatus: {
					connected: connection?.available || false,
					lastHeartbeatTime: connection?.lastHeartbeatTime,
					local: connection?.local,
				},
				instanceRecord,
				broadcastAuth: true,
			};
		});

		return API.v1.success({
			instances: result,
		});
	},
);
