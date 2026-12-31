import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isUserDeactivateIdleParamsPOST } from './UserDeactivateIdleParamsPOST';

describe('UserDeactivateIdleParamsPOST (definition/rest/v1)', () => {
	describe('isUserDeactivateIdleParamsPOST', () => {
		it('should be a function', () => {
			assert.equal(typeof isUserDeactivateIdleParamsPOST, 'function');
		});

		it('should return true if daysIdle is 0', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ daysIdle: 0 }), true);
		});

		it('should return true if daysIdle is 30', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ daysIdle: 30 }), true);
		});

		it('should return true if daysIdle and role are provided', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ daysIdle: 30, role: 'guest' }), true);
		});

		it('should return false if daysIdle is negative', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ daysIdle: -1 }), false);
		});

		it('should return false if daysIdle is missing', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ role: 'guest' }), false);
		});

		it('should return false if an extra property is provided', () => {
			assert.equal(isUserDeactivateIdleParamsPOST({ daysIdle: 30, extra: 'extra' }), false);
		});
	});
});
