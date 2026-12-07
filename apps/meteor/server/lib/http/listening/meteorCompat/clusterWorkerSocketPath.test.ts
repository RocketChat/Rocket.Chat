import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { requireFresh } from '../../../../../tests/mocks/utils/requireFresh';

// The expectations are the paths Meteor's webapp 2.3.0 builds for the same worker.
describe('clusterWorkerSocketPath', () => {
	let clusterWorkerSocketPath: typeof import('./clusterWorkerSocketPath').clusterWorkerSocketPath;
	let parseListenOptions: typeof import('../listenOptions').parseListenOptions;

	before(async () => {
		mock.module('node:cluster', { defaultExport: { isWorker: true, worker: { id: 7 } } });
		({ clusterWorkerSocketPath } = await import('./clusterWorkerSocketPath'));
		({ parseListenOptions } = requireFresh<typeof import('../listenOptions')>(require, '../listenOptions', './clusterWorkerSocketPath'));
	});

	after(() => mock.restoreAll());

	it('names the socket file after the worker id', () => {
		expect(clusterWorkerSocketPath('/var/run/rc.sock', {}, { id: 3 })).to.equal('/var/run/rc.sock.3.sock');
		expect(clusterWorkerSocketPath('/var/run/rc.sock', { name: '' }, { id: 3 })).to.equal('/var/run/rc.sock.3.sock');
	});

	it('names the socket file after the name in the environment when set', () => {
		expect(clusterWorkerSocketPath('/var/run/rc.sock', { name: 'web' }, { id: 3 })).to.equal('/var/run/rc.sock.web.sock');
	});

	it('keeps the path outside a cluster worker', () => {
		expect(clusterWorkerSocketPath('/var/run/rc.sock', { name: 'web' }, null)).to.equal('/var/run/rc.sock');
	});

	it("makes a cluster worker listen on its own socket file, whatever the worker's PORT", () => {
		expect(parseListenOptions({ UNIX_SOCKET_PATH: '/var/run/rc.sock', PORT: '3000' })).to.deep.equal({
			socketFile: '/var/run/rc.sock.7.sock',
		});
		expect(parseListenOptions({ UNIX_SOCKET_PATH: '/var/run/rc.sock', name: 'web' })).to.deep.equal({
			socketFile: '/var/run/rc.sock.web.sock',
		});
	});
});
