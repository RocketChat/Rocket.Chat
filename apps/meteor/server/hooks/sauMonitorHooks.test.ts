import { after, before, describe, it, mock } from 'node:test';

import type { Session } from '@rocket.chat/ddp-server';
import { ConnectionLifecycle } from '@rocket.chat/ddp-server';
import { expect } from 'chai';

import { sauEvents } from '../services/sauMonitor/events';

describe('sauMonitorHooks', () => {
	const lifecycle = new ConnectionLifecycle();
	const session = { connection: { id: 'connection-id' } } as Session;

	before(async () => {
		mock.module('@rocket.chat/instance-status', { exports: { InstanceStatus: { id: () => 'instance-id' } } });
		mock.module('../lib/realtime/sessions', { exports: { lifecycle } });
		await import('./sauMonitorHooks');
	});

	after(() => mock.restoreAll());

	it('tells the SAU monitor when a session connects and disconnects', () => {
		const events: unknown[] = [];
		sauEvents.on('sau.socket.connected', (data) => events.push(['connected', data]));
		sauEvents.on('sau.socket.disconnected', (data) => events.push(['disconnected', data]));

		lifecycle.emit('connected', session);
		lifecycle.emit('disconnected', session);

		const data = { instanceId: 'instance-id', connectionId: 'connection-id' };
		expect(events).to.deep.equal([
			['connected', data],
			['disconnected', data],
		]);
	});
});
