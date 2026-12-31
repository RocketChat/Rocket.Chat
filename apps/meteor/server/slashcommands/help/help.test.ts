import { beforeEach, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { loadSlashCommand } from '../../../tests/mocks/server/slashcommands/helpers';

describe('/help', () => {
	let findUser: sinon.SinonStub;
	let slashCommand: ReturnType<typeof loadSlashCommand>;

	beforeEach(() => {
		findUser = sinon.stub();
		mockModel('Users', { findOneById: findUser });
		slashCommand = loadSlashCommand('help/server');
	});

	[
		{ user: { _id: 'actor', language: 'pt' }, language: 'de', expected: 'pt' },
		{ user: { _id: 'actor' }, language: 'de', expected: 'de' },
		{ user: null, language: undefined, expected: 'en' },
	].forEach(({ user, language, expected }) => {
		it(`lists the shortcuts in ${expected}`, async () => {
			findUser.resolves(user);
			slashCommand.settings.get.withArgs('Language').returns(language);

			await slashCommand.runCommand('help');

			sinon.assert.called(slashCommand.translate);
			slashCommand.translate.getCalls().forEach((call) => expect(call.args[1]).to.include({ lng: expected }));
			sinon.assert.calledOnce(slashCommand.broadcast);
		});
	});
});
