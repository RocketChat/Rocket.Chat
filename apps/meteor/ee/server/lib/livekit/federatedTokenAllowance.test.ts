import { describe, it } from 'node:test';

import { expect } from 'chai';

import { FEDERATED_TOKENS_PER_ADDRESS, FEDERATED_TOKENS_PER_USER, consumeFederatedTokenAllowance } from './federatedTokenAllowance';

describe('consumeFederatedTokenAllowance', () => {
	it("refuses a user past their own allowance without touching another user's", () => {
		for (let i = 0; i < FEDERATED_TOKENS_PER_USER.numRequestsAllowed; i++) {
			expect(consumeFederatedTokenAllowance('busy-user').allowed).to.equal(true);
		}

		const refused = consumeFederatedTokenAllowance('busy-user');
		expect(refused.allowed).to.equal(false);
		expect(refused.timeToReset).to.be.greaterThan(0);

		expect(consumeFederatedTokenAllowance('colleague-on-the-same-network').allowed).to.equal(true);
	});

	it("leaves room under one address's ceiling for many users at once", () => {
		expect(FEDERATED_TOKENS_PER_ADDRESS.numRequestsAllowed).to.be.at.least(FEDERATED_TOKENS_PER_USER.numRequestsAllowed * 10);
	});
});
