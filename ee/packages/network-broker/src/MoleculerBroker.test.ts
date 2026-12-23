import { ServiceClass } from '@rocket.chat/core-services';
import { expect } from 'chai';
import sinon from 'sinon';

import { MoleculerBroker } from './MoleculerBroker';

type ServiceSchema = { name: string; stopped: () => Promise<void> };

class DelayedStopBroker {
	services = new Map<string, ServiceSchema>();

	createService(schema: ServiceSchema) {
		this.services.set(schema.name, schema);
	}

	async destroyService(name: string) {
		await new Promise((resolve) => setTimeout(resolve, 1000));

		await this.services.get(name)?.stopped();

		this.services.delete(name);
	}
}

const broker = new MoleculerBroker(new DelayedStopBroker() as any);

describe('MoleculerBroker', () => {
	it('should wait services to be fully destroyed', async () => {
		const stoppedStub = sinon.stub();

		const instance = new (class extends ServiceClass {
			name = 'test';

			async stopped() {
				stoppedStub();
			}
		})();

		broker.createService(instance);
		await broker.destroyService(instance);

		expect(stoppedStub.called).to.be.true;
	});

	it('should emit a balanced event, so one instance of each listening service receives it', async () => {
		const emit = sinon.stub().resolves();
		const balanced = new MoleculerBroker({ emit } as any);

		await balanced.emitToOne('room.user-activity', { rid: 'r1', uid: 'u1', activities: ['user-typing'] });

		expect(emit.calledOnceWith('room.user-activity', [{ rid: 'r1', uid: 'u1', activities: ['user-typing'] }])).to.be.true;
	});

	it('should log a failed ephemeral message without rejecting the awaited broadcast', async () => {
		const error = new Error('MAX_PAYLOAD_EXCEEDED');
		const logger = { error: sinon.stub() };
		const failing = new MoleculerBroker({ broadcast: sinon.stub().rejects(error), logger } as any);

		await failing.broadcast('notify.ephemeralMessage', 'u1', 'r1', { msg: 'Could not hide room' });

		expect(logger.error.calledOnceWith('Failed to send event notify.ephemeralMessage', error)).to.be.true;
	});

	it('should handle rejected sends when the caller does not await the event', async () => {
		const error = new Error('MAX_PAYLOAD_EXCEEDED');
		const logger = { error: sinon.stub() };
		const send = sinon.stub().rejects(error);
		const failing = new MoleculerBroker({ broadcast: send, broadcastLocal: send, emit: send, logger } as any);

		void failing.broadcast('presence.status', { user: { _id: 'u1', roles: [] }, previousStatus: undefined });
		void failing.broadcastLocal('actions.changed');
		void failing.broadcastToServices(['ddp-streamer'], 'user.forceLogout', 'u1');
		void failing.emitToOne('room.user-activity', { rid: 'r1', uid: 'u1', activities: ['user-typing'] });
		await new Promise((resolve) => setImmediate(resolve));

		expect(logger.error.args).to.have.deep.members([
			['Failed to send event presence.status', error],
			['Failed to send event actions.changed', error],
			['Failed to send event user.forceLogout', error],
			['Failed to send event room.user-activity', error],
		]);
	});
});

describe('MoleculerBroker.isTransporterConnected', () => {
	const isConnected = (transit?: unknown) => new MoleculerBroker({ transit } as any).isTransporterConnected();

	it('should be true for a broker without a transporter', async () => {
		expect(await isConnected()).to.be.true;
	});

	it('should be false when the transporter is disconnected', async () => {
		expect(await isConnected({ tx: { connected: false } })).to.be.false;
	});

	it('should be true for a connected transporter whose client has no round trip', async () => {
		expect(await isConnected({ tx: { connected: true, client: {} } })).to.be.true;
	});

	it('should be true when the server answers the round trip', async () => {
		expect(await isConnected({ tx: { connected: true, client: { rtt: sinon.stub().resolves(1) } } })).to.be.true;
	});

	it('should be false while the client of a connected transporter reconnects', async () => {
		const rtt = sinon.stub().rejects(new Error('DISCONNECT'));

		expect(await isConnected({ tx: { connected: true, client: { rtt } } })).to.be.false;
	});

	it('should be false when the server does not answer the round trip in time', async () => {
		const clock = sinon.useFakeTimers();

		try {
			const connected = isConnected({ tx: { connected: true, client: { rtt: () => new Promise(() => undefined) } } });
			await clock.tickAsync(5000);

			expect(await connected).to.be.false;
		} finally {
			clock.restore();
		}
	});
});
