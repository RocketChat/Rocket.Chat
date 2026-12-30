import { describe, it } from 'node:test';

import type { ISetting } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { CachedSettings } from './CachedSettings';

describe('CachedSettings.getByRegexp', () => {
	it('should give the id and value of every setting whose id matches', () => {
		const settings = new CachedSettings();
		settings.initialized();
		for (const [_id, value] of Object.entries({ LDAP_Enable: true, SMTP_Host: 'mail', LDAP_Port: 389 })) {
			settings.set({ _id, value } as ISetting);
		}

		expect(settings.getByRegexp(/^LDAP_/)).to.deep.equal([
			['LDAP_Enable', true],
			['LDAP_Port', 389],
		]);
		expect(settings.getByRegexp(/^SAML_/)).to.deep.equal([]);
	});
});
