import { before, describe, it } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { format } from 'date-fns';
import sinon from 'sinon';

import { handleUserCreated } from './users';

const saveUserData = sinon.stub();

describe('handleUserCreated', () => {
	before(() => mockModel('Analytics', { saveUserData }));

	it('should count the user on the current day when the callback receives no creation date', async () => {
		await handleUserCreated({ _id: 'user-id' } as IUser);

		expect(saveUserData.calledOnceWithExactly({ date: Number(format(new Date(), 'yyyyMMdd')) })).to.be.true;
	});
});
