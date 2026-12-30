import { randomUUID } from 'node:crypto';

import type { IInstanceStatus } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { InstanceStatus as InstanceStatusModel } from '@rocket.chat/models';

const logger = new Logger('InstanceStatus');

export const defaultPingInterval = parseInt(String(process.env.MULTIPLE_INSTANCES_PING_INTERVAL)) || 10;
export const indexExpire = (parseInt(String(process.env.MULTIPLE_INSTANCES_EXPIRE)) || Math.ceil((defaultPingInterval * 3) / 60)) * 60;

const ID = randomUUID();
const id = (): IInstanceStatus['_id'] => ID;

const currentInstance = {
	name: '',
	extraInformation: {},
};

let pingInterval: NodeJS.Timeout | null;

function start() {
	stop();
	pingInterval = setInterval(async () => ping(), defaultPingInterval * 1000);
}

function stop() {
	if (!pingInterval) {
		return;
	}
	clearInterval(pingInterval);
	pingInterval = null;
}

let indexSetup: Promise<void> | undefined;

function ensureIndexes() {
	indexSetup ??= createIndexes().catch((err) => {
		// Retry on the next heartbeat without starting overlapping index checks.
		indexSetup = undefined;
		logger.error({ msg: 'Error creating the instance status expiration index', err });
	});
}

async function createIndexes() {
	const indexes = await InstanceStatusModel.indexes().catch(() => []);
	const expirationIndex = indexes.find(({ key }) => key?._updatedAt === 1 && Object.keys(key).length === 1);

	if (expirationIndex?.expireAfterSeconds === indexExpire) {
		return;
	}

	if (expirationIndex?.name) {
		// Another instance may have dropped it first; if the old index is still there, creating the new one fails and is logged
		await InstanceStatusModel.dropIndex(expirationIndex.name).catch(() => undefined);
	}

	await InstanceStatusModel.createIndex({ _updatedAt: 1 }, { expireAfterSeconds: indexExpire });
}

async function registerInstance(name: string, extraInformation: Partial<IInstanceStatus['extraInformation']>): Promise<unknown> {
	ensureIndexes();

	currentInstance.name = name;
	currentInstance.extraInformation = extraInformation;

	const result = await InstanceStatusModel.upsertInstance({
		_id: id(),
		pid: process.pid,
		name,
		extraInformation: extraInformation as IInstanceStatus['extraInformation'],
	});

	start();
	process.on('exit', onExit);

	return result;
}

async function unregisterInstance() {
	try {
		const result = await InstanceStatusModel.removeInstanceById(id());
		stop();
		process.removeListener('exit', onExit);
		return result;
	} catch (e) {
		return e;
	}
}

async function updateConnections(connections: number) {
	await InstanceStatusModel.updateConnections(id(), connections);
}

async function ping() {
	const result = await InstanceStatusModel.setDocumentHeartbeat(ID);
	ensureIndexes();

	if (result.modifiedCount === 0) {
		await registerInstance(currentInstance.name, currentInstance.extraInformation);
	}
}

async function onExit() {
	await unregisterInstance();
}

export const InstanceStatus = {
	defaultPingInterval,
	id,
	indexExpire,
	registerInstance,
	updateConnections,
};
