import { describe, it } from 'node:test';

import { expect } from 'chai';

import { createSettingMatcher } from './createSettingMatcher';
import { getSettingDefaults } from './getSettingDefaults';

describe('getSettingDefaults', () => {
	it('should return based on _id type value', () => {
		const setting = getSettingDefaults({ _id: 'test', value: 'test', type: 'string' });

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('i18nDescription').to.be.equal('test_Description');

		expect(setting).to.have.property('value').to.be.equal('test');
		expect(setting).to.have.property('packageValue').to.be.equal('test');

		expect(setting).to.have.property('type').to.be.equal('string');

		expect(setting).to.have.property('blocked').to.be.equal(false);

		expect(setting).to.not.have.property('multiline');
		expect(setting).to.not.have.property('values');

		expect(setting).to.not.have.property('group');
		expect(setting).to.not.have.property('section');
		expect(setting).to.not.have.property('tab');
	});

	it('should return a sorter value', () => {
		const setting = getSettingDefaults({ _id: 'test', value: 'test', type: 'string', sorter: 1 });

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('sorter').to.be.equal(1);
	});

	it('should return a private setting', () => {
		const setting = getSettingDefaults({
			_id: 'test',
			value: 'test',
			type: 'string',
			public: false,
		});

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('public').to.be.equal(false);
	});

	it('should return a public setting', () => {
		const setting = getSettingDefaults({
			_id: 'test',
			value: 'test',
			type: 'string',
			public: true,
		});

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('public').to.be.equal(true);
	});

	it('should return a blocked setting', () => {
		const setting = getSettingDefaults({
			_id: 'test',
			value: 'test',
			type: 'string',
			blocked: true,
		});

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('blocked').to.be.equal(true);
	});

	it('should return a blocked setting set by env', () => {
		const setting = getSettingDefaults({ _id: 'test', value: 'test', type: 'string' }, new Set(['test']));

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('blocked').to.be.equal(true);
	});

	it('should return a package value', () => {
		const setting = getSettingDefaults({ _id: 'test', value: true, type: 'string' }, new Set(['test']));

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.have.property('blocked').to.be.equal(true);
	});

	it('should not return undefined options', () => {
		const setting = getSettingDefaults(
			{ _id: 'test', value: true, type: 'string', section: undefined, group: undefined },
			new Set(['test']),
		);

		expect(setting).to.be.an('object');
		expect(setting).to.have.property('_id');

		expect(setting).to.not.have.property('section');
		expect(setting).to.not.have.property('group');
	});

	describe('with wildcard lists from env', () => {
		const flagsOf = (_id: string, { blocked = '', hidden = '', wizard = '' }: { blocked?: string; hidden?: string; wizard?: string }) => {
			const setting = getSettingDefaults(
				{ _id, value: 'test', type: 'string' },
				createSettingMatcher(blocked),
				createSettingMatcher(hidden),
				createSettingMatcher(wizard),
			);
			return { blocked: setting.blocked, hidden: setting.hidden, requiredOnWizard: setting.requiredOnWizard };
		};

		it('should block every setting with "*"', () => {
			expect(flagsOf('Site_Url', { blocked: '*' })).to.include({ blocked: true, hidden: false });
			expect(flagsOf('Some_Setting_Added_Later', { blocked: '*' })).to.include({ blocked: true });
		});

		it('should block the settings that match a prefix glob', () => {
			expect(flagsOf('Accounts_AllowUsernameChange', { blocked: 'Accounts_*' })).to.include({ blocked: true });
			expect(flagsOf('Site_Url', { blocked: 'Accounts_*' })).to.include({ blocked: false });
		});

		it('should not block a setting an exclusion matches', () => {
			expect(flagsOf('Site_Url', { blocked: '*,!Site_Url,!Layout_*' })).to.include({ blocked: false });
			expect(flagsOf('Layout_Home_Body', { blocked: '*,!Site_Url,!Layout_*' })).to.include({ blocked: false });
			expect(flagsOf('LDAP_Enable', { blocked: '*,!Site_Url,!Layout_*' })).to.include({ blocked: true });
		});

		it('should keep a setting blocked in code even when the env list excludes it', () => {
			const setting = getSettingDefaults(
				{ _id: 'Site_Url', value: 'test', type: 'string', blocked: true },
				createSettingMatcher('*,!Site_Url'),
			);

			expect(setting).to.have.property('blocked').to.be.equal(true);
		});

		it('should hide the settings that match a prefix glob', () => {
			expect(flagsOf('Cloud_Workspace_Id', { hidden: 'Cloud_*' })).to.include({ hidden: true, blocked: false });
			expect(flagsOf('Site_Url', { hidden: 'Cloud_*' })).to.include({ hidden: false });
		});

		it('should apply each list to its own flag', () => {
			expect(flagsOf('Cloud_Workspace_Id', { blocked: '*', hidden: 'Cloud_*', wizard: 'Organization_*' })).to.deep.equal({
				blocked: true,
				hidden: true,
				requiredOnWizard: false,
			});
			expect(flagsOf('Organization_Name', { blocked: '*,!Organization_*', hidden: 'Cloud_*', wizard: 'Organization_*' })).to.deep.equal({
				blocked: false,
				hidden: false,
				requiredOnWizard: true,
			});
		});
	});
});
