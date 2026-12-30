import os from 'node:os';

import type { AppStatusReport, ClusterTransport, EventSignatures, LocalBroker } from '@rocket.chat/core-services';
import { Apps, License, ServiceClassInternal, Settings } from '@rocket.chat/core-services';
import type { IInstanceStatus } from '@rocket.chat/core-typings';
import { ejsonStringify, ejsonParse } from '@rocket.chat/ddp-server';
import { InstanceStatus, defaultPingInterval, indexExpire } from '@rocket.chat/instance-status';
import { InstanceStatus as InstanceStatusRaw } from '@rocket.chat/models';
import type { BrokerNode } from 'moleculer';
import { ServiceBroker, Transporters, Serializers } from 'moleculer';

import { SystemLogger } from '../../../../server/lib/logger/system';
import { AppsEngineNoNodesFoundError } from '../../../../server/services/apps-engine/service';
import type { IInstanceService } from '../../sdk/types/IInstanceService';
import { getEncryption, getEncryptionWarning } from './getEncryption';
import { getLogger } from './getLogger';
import { getTransporter } from './getTransporter';

const hostIP = process.env.INSTANCE_IP ? String(process.env.INSTANCE_IP).trim() : 'localhost';

const { Base } = Serializers;

class EJSONSerializer extends Base {
	override serialize(obj: any): Buffer {
		return Buffer.from(ejsonStringify(obj));
	}

	override deserialize(buf: Buffer): any {
		return ejsonParse(buf.toString());
	}
}

type ClusterBroker = Pick<LocalBroker, 'setClusterTransport' | 'broadcastLocal'>;

export class InstanceService extends ServiceClassInternal implements IInstanceService {
	protected name = 'instance';

	private transporter: Transporters.TCP | Transporters.NATS;

	private broker: ServiceBroker;

	private troubleshootDisableInstanceBroadcast = false;

	private readonly clusterTransport: ClusterTransport = {
		publish: async (event, args) => {
			if (this.troubleshootDisableInstanceBroadcast) {
				return;
			}

			await this.broker.broadcast('event', { event, args }, { meta: { propagateEventErrors: true } });
		},
	};

	constructor(private readonly localBroker: ClusterBroker) {
		super();

		this.onEvent('license.module', ({ module, valid }) => {
			if (module === 'scalability' && valid) {
				this.startBroadcast();
			}
		});

		this.onSettingChanged('Troubleshoot_Disable_Instance_Broadcast', async ({ setting }): Promise<void> => {
			const { value } = setting;

			if (typeof value !== 'boolean') {
				return;
			}

			if (this.troubleshootDisableInstanceBroadcast === value) {
				return;
			}

			this.troubleshootDisableInstanceBroadcast = value;
		});
	}

	override async created() {
		const transporter = getTransporter({
			transporter: process.env.TRANSPORTER,
			port: process.env.TCP_PORT,
			extra: process.env.TRANSPORTER_EXTRA,
		});

		const isTransporterTCP = typeof transporter !== 'string';

		const encryptionWarning = getEncryptionWarning(process.env.MOLECULER_ENCRYPTION_SECRET, isTransporterTCP ? 'tcp' : 'nats');
		if (encryptionWarning) {
			SystemLogger.warn(encryptionWarning);
		}

		this.transporter = isTransporterTCP ? new Transporters.TCP(transporter) : new Transporters.NATS({ url: transporter });

		this.broker = new ServiceBroker({
			nodeID: InstanceStatus.id(),
			transporter: this.transporter,
			serializer: new EJSONSerializer(),
			heartbeatInterval: defaultPingInterval,
			heartbeatTimeout: indexExpire,
			...getLogger(process.env),
			...getEncryption(process.env),
		});

		const { localBroker } = this;

		this.broker.createService({
			name: 'matrix',
			events: {
				event(ctx: any) {
					const { event, args } = ctx.params as { event: keyof EventSignatures; args: unknown[] };

					if (ctx.nodeID === InstanceStatus.id()) {
						return;
					}

					void localBroker.broadcastLocal(event, ...(args as Parameters<EventSignatures[typeof event]>));
				},
			},
			actions: {
				getAppsStatus(_ctx) {
					return Apps.getAppsStatusLocal();
				},
			},
		});

		if (isTransporterTCP) {
			const changeStream = InstanceStatusRaw.watchActiveInstances();

			changeStream
				.on('change', (change) => {
					if (change.operationType === 'update') {
						return;
					}
					if (change.operationType === 'insert' && change.fullDocument?.extraInformation?.tcpPort) {
						this.connectNode(change.fullDocument);
						return;
					}
					if (change.operationType === 'delete') {
						this.disconnectNode(change.documentKey._id);
					}
				})
				.once('error', (err) => {
					SystemLogger.error({ msg: 'Error in InstanceStatus change stream:', err });
				});
		}
	}

	private connectNode(record: IInstanceStatus) {
		if (record._id === InstanceStatus.id()) {
			return;
		}

		const { host, tcpPort } = record.extraInformation;

		// oxlint-disable-next-line typescript/no-unsafe-call -- TcpTransporter internals are not in moleculer's types
		(this.broker?.transit?.tx as any).addOfflineNode(record._id, host, tcpPort);
	}

	private disconnectNode(nodeId: string) {
		// oxlint-disable-next-line typescript/no-unsafe-call -- TcpTransporter internals are not in moleculer's types
		(this.broker.transit?.tx as any).nodes.disconnected(nodeId, false);
		// oxlint-disable-next-line typescript/no-unsafe-call -- TcpTransporter internals are not in moleculer's types
		(this.broker.transit?.tx as any).nodes.nodes.delete(nodeId);
	}

	override async started() {
		await this.broker.start();

		const instance = {
			host: hostIP,
			port: String(process.env.PORT).trim(),
			tcpPort: (this.broker.transit?.tx as any)?.nodes?.localNode?.port,
			os: {
				type: os.type(),
				platform: os.platform(),
				arch: os.arch(),
				release: os.release(),
				uptime: os.uptime(),
				loadavg: os.loadavg(),
				totalmem: os.totalmem(),
				freemem: os.freemem(),
				cpus: os.cpus().length,
			},
			nodeVersion: process.version,
		};

		await InstanceStatus.registerInstance('rocket.chat', instance);

		try {
			const hasLicense = await License.hasModule('scalability');
			if (!hasLicense) {
				return;
			}

			this.troubleshootDisableInstanceBroadcast = await Settings.get<boolean>('Troubleshoot_Disable_Instance_Broadcast');

			this.startBroadcast();
		} catch (error) {
			console.error('Instance service did not start correctly', error);
		}
	}

	private startBroadcast() {
		this.localBroker.setClusterTransport(this.clusterTransport);
	}

	async getInstances(): Promise<BrokerNode[]> {
		return this.broker.call('$node.list', { onlyAvailable: true });
	}

	async getAppsStatusInInstances(): Promise<AppStatusReport> {
		const instances = await this.getInstances();

		if (instances.length < 2) {
			throw new AppsEngineNoNodesFoundError();
		}

		const control: Promise<void>[] = [];
		const statusByApp: AppStatusReport = {};

		instances.forEach((instance) => {
			const { id: instanceId } = instance;

			control.push(
				(async () => {
					const appsStatus = await this.broker.call<Awaited<ReturnType<(typeof Apps)['getAppsStatusLocal']>>, null>(
						'matrix.getAppsStatus',
						null,
						{ nodeID: instanceId },
					);

					if (!appsStatus) {
						throw new Error(`Failed to get apps status from instance ${instanceId}`);
					}

					appsStatus.forEach(({ status, appId }) => {
						if (!statusByApp[appId]) {
							statusByApp[appId] = [];
						}

						statusByApp[appId].push({ instanceId, isLocal: instance.local, status });
					});
				})(),
			);
		});

		await Promise.all(control);

		return statusByApp;
	}
}
