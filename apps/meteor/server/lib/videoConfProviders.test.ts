import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let videoConfProviders: typeof import('./videoConfProviders').videoConfProviders;

describe('videoConfProviders', () => {
	before(async () => {
		mock.module('../settings', { exports: { settings: { get: () => undefined } } });
		({ videoConfProviders } = await import('./videoConfProviders'));
	});

	after(() => mock.restoreAll());

	it('should list the providers in registration order, labelled with their key when the label is empty', () => {
		videoConfProviders.registerProvider('Jitsi', {}, 'app-1');
		videoConfProviders.registerProvider('Pexip', {}, 'app-2', 'Pexip Rooms');
		videoConfProviders.registerProvider('BBB', {}, 'app-3', '');

		expect(videoConfProviders.getProviderList()).to.deep.equal([
			{ key: 'jitsi', label: 'Jitsi' },
			{ key: 'pexip', label: 'Pexip Rooms' },
			{ key: 'bbb', label: 'bbb' },
		]);
	});
});
