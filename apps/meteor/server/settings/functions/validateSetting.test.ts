import { describe, it } from 'node:test';

import { expect } from 'chai';

import { validateSetting } from './validateSetting';

describe('validateSettings', () => {
	it('should validate the type string', () => {
		expect(() => validateSetting('test', 'string', 'value')).to.not.throw();
	});
	it('should throw an error expecting string receiving int', () => {
		expect(() => validateSetting('test', 'string', 10)).to.throw();
	});
	it('should validate the type int', () => {
		expect(() => validateSetting('test', 'int', 10)).to.not.throw();
	});
	it('should throw an error expecting int receiving string', () => {
		expect(() => validateSetting('test', 'int', '10')).to.throw();
	});
	it('should validate the type boolean', () => {
		expect(() => validateSetting('test', 'boolean', true)).to.not.throw();
	});
	it('should throw an error expecting boolean receiving string', () => {
		expect(() => validateSetting('test', 'boolean', 'true')).to.throw();
	});
	it('should validate the type date', () => {
		expect(() => validateSetting('test', 'date', new Date())).to.not.throw();
	});
	it('should throw an error expecting date receiving string', () => {
		expect(() => validateSetting('test', 'date', '2019-01-01')).to.throw();
	});
	it('should validate the type multiSelect', () => {
		expect(() => validateSetting('test', 'multiSelect', [])).to.not.throw();
	});
	it('should throw an error expecting multiSelect receiving string', () => {
		expect(() => validateSetting('test', 'multiSelect', '[]')).to.throw();
	});
	it('should validate the type multiLookup', () => {
		expect(() => validateSetting('test', 'multiLookup', [])).to.not.throw();
	});
	it('should throw an error expecting multiLookup receiving string', () => {
		expect(() => validateSetting('test', 'multiLookup', '[]')).to.throw();
	});
	it('should validate the type action receiving an endpoint', () => {
		expect(() => validateSetting('test', 'action', { method: 'POST', path: '/v1/smtp.test' })).to.not.throw();
	});
	it('should throw an error expecting action receiving a method name', () => {
		expect(() => validateSetting('test', 'action', 'sendSMTPTestEmail')).to.throw();
	});
});
