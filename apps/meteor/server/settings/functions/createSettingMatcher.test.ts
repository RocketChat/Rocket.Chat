import { describe, it } from 'node:test';

import { expect } from 'chai';

import { createSettingMatcher } from './createSettingMatcher';

const matching = (list: string | undefined, ids: string[]) => {
	const matcher = createSettingMatcher(list);
	return ids.filter((id) => matcher.has(id));
};

const IDS = ['Site_Url', 'Site_Name', 'Accounts_AllowUsernameChange', 'Accounts_OAuth_Google', 'LDAP_Enable', 'Layout_Home_Body', 'Layout'];

describe('createSettingMatcher', () => {
	it('should match nothing when the list is missing or empty', () => {
		expect(matching(undefined, IDS)).to.be.empty;
		expect(matching('', IDS)).to.be.empty;
		expect(matching(' , ,, ', IDS)).to.be.empty;
	});

	it('should match every setting and group with "*"', () => {
		expect(matching('*', IDS)).to.deep.equal(IDS);
	});

	it('should match the IDs that start with the prefix of a glob', () => {
		expect(matching('Accounts_*', IDS)).to.deep.equal(['Accounts_AllowUsernameChange', 'Accounts_OAuth_Google']);
		expect(matching('Accounts_OAuth_*', IDS)).to.deep.equal(['Accounts_OAuth_Google']);
	});

	it('should match a glob prefix that is a whole ID', () => {
		expect(matching('Layout*', IDS)).to.deep.equal(['Layout_Home_Body', 'Layout']);
		expect(matching('Layout_*', IDS)).to.deep.equal(['Layout_Home_Body']);
	});

	it('should match exact IDs only as a whole, as before wildcards existed', () => {
		expect(matching('Site_Url,LDAP_Enable', IDS)).to.deep.equal(['Site_Url', 'LDAP_Enable']);
		expect(matching('Site', IDS)).to.be.empty;
		expect(matching('Site_url', IDS)).to.be.empty;
	});

	it('should treat a "*" that is not the last character as part of an exact ID', () => {
		expect(matching('Accounts_*_Google', IDS)).to.be.empty;
		expect(matching('*_Url', IDS)).to.be.empty;
	});

	it('should leave out what an exclusion matches, whatever the order of the entries', () => {
		expect(matching('*,!Site_Url', IDS)).to.deep.equal(IDS.filter((id) => id !== 'Site_Url'));
		expect(matching('!Site_Url,*', IDS)).to.deep.equal(IDS.filter((id) => id !== 'Site_Url'));
	});

	it('should let an exclusion win over an exact include of the same ID', () => {
		expect(matching('Site_Url,Site_Name,!Site_Url', IDS)).to.deep.equal(['Site_Name']);
	});

	it('should leave out what a glob exclusion matches', () => {
		expect(matching('*,!Accounts_*', IDS)).to.deep.equal(['Site_Url', 'Site_Name', 'LDAP_Enable', 'Layout_Home_Body', 'Layout']);
		expect(matching('Accounts_*,!Accounts_OAuth_*', IDS)).to.deep.equal(['Accounts_AllowUsernameChange']);
	});

	it('should match nothing with exclusions alone', () => {
		expect(matching('!Site_Url', IDS)).to.be.empty;
		expect(matching('*,!*', IDS)).to.be.empty;
	});

	it('should ignore whitespace around entries and after "!"', () => {
		expect(matching('  Site_Url , Accounts_*  ,\tLDAP_Enable\n', IDS)).to.deep.equal([
			'Site_Url',
			'Accounts_AllowUsernameChange',
			'Accounts_OAuth_Google',
			'LDAP_Enable',
		]);
		expect(matching('*, ! Site_Url ,!  Layout*', IDS)).to.deep.equal([
			'Site_Name',
			'Accounts_AllowUsernameChange',
			'Accounts_OAuth_Google',
			'LDAP_Enable',
		]);
	});

	it('should ignore an exclusion with no ID', () => {
		expect(matching('Site_Url,!,! ', IDS)).to.deep.equal(['Site_Url']);
	});

	it('should combine "*", globs, exact IDs, exclusions, whitespace and empty entries in one list', () => {
		expect(matching(' Site_*, , LDAP_Enable,!Site_Name ,Accounts_*,,! Accounts_OAuth_* ', IDS)).to.deep.equal([
			'Site_Url',
			'Accounts_AllowUsernameChange',
			'LDAP_Enable',
		]);
		expect(matching('*, !Site_Url, !Layout_*', IDS)).to.deep.equal([
			'Site_Name',
			'Accounts_AllowUsernameChange',
			'Accounts_OAuth_Google',
			'LDAP_Enable',
			'Layout',
		]);
	});
});
