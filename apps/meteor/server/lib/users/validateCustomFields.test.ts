import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let customFieldsSetting = '';

let validateCustomFields: typeof import('./validateCustomFields').validateCustomFields;

describe('validateCustomFields', () => {
	before(async () => {
		mock.module('../../settings', {
			exports: {
				settings: {
					get: (key: string) => (key === 'Accounts_CustomFields' ? customFieldsSetting : undefined),
				},
			},
		});
		({ validateCustomFields } = await import('./validateCustomFields'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		customFieldsSetting = '';
	});

	it('skips validation when Accounts_CustomFields is empty or whitespace', () => {
		customFieldsSetting = '   ';

		expect(() => validateCustomFields({})).to.not.throw();
	});

	it('throws when Accounts_CustomFields contains invalid JSON', () => {
		customFieldsSetting = '{invalid';

		expect(() => validateCustomFields({})).to.throw().with.property('error', 'error-invalid-customfield-json');
	});

	[
		'null',
		'[]',
		'123',
		'"text"',
		'{"nickname": null}',
		'{"nickname": []}',
		'{"role": {"type": "select"}}',
		'{"role": {"type": "select", "options": {}}}',
		'{"role": {"type": "select", "required": true, "options": {}}}',
		'{"role": {"type": "select", "options": "student"}}',
	].forEach((raw) => {
		it(`throws when Accounts_CustomFields parses to invalid metadata (${raw})`, () => {
			customFieldsSetting = raw;

			expect(() => validateCustomFields({})).to.throw().with.property('error', 'error-invalid-customfield-json');
		});
	});

	it('rejects missing, empty, or whitespace-only required text fields', () => {
		customFieldsSetting = JSON.stringify({
			department: { type: 'text', required: true },
		});

		for (const fields of [{}, { department: '' }, { department: '   ' }]) {
			expect(() => validateCustomFields(fields))
				.to.throw('Field department is required')
				.with.property('error', 'error-user-registration-custom-field');
		}
	});

	it('rejects missing, null, empty, or invalid required select fields', () => {
		customFieldsSetting = JSON.stringify({
			role: { type: 'select', options: ['teacher', 'student'], required: true },
		});

		for (const value of [undefined, null, '']) {
			expect(() => validateCustomFields({ role: value }))
				.to.throw('Field role is required')
				.with.property('error', 'error-user-registration-custom-field');
		}

		expect(() => validateCustomFields({ role: 'god' }))
			.to.throw('Value for field role is invalid')
			.with.property('error', 'error-user-registration-custom-field');
	});

	it('allows omitting or leaving optional select fields empty', () => {
		customFieldsSetting = JSON.stringify({
			role: { type: 'select', options: ['teacher', 'student'], required: false },
		});

		for (const fields of [{}, { role: undefined }, { role: null }, { role: '' }, { role: '   ' }]) {
			expect(() => validateCustomFields(fields)).to.not.throw();
		}
	});

	it('rejects invalid string and non-string values on optional select fields', () => {
		customFieldsSetting = JSON.stringify({
			role: { type: 'select', options: ['teacher', 'student'], required: false },
		});

		for (const value of ['god', false, 0, {}]) {
			expect(() => validateCustomFields({ role: value }))
				.to.throw('Value for field role is invalid')
				.with.property('error', 'error-user-registration-custom-field');
		}
	});

	it('rejects non-primitive values with the custom-field error instead of throwing a TypeError', () => {
		customFieldsSetting = JSON.stringify({
			nickname: { type: 'text', required: false },
			role: { type: 'select', options: ['teacher', 'student'], required: false },
		});

		for (const badValue of [Object.create(null), { toString: null }, {}, []]) {
			expect(() => validateCustomFields({ nickname: badValue }))
				.to.throw('Value for field nickname is invalid')
				.with.property('error', 'error-user-registration-custom-field');
			expect(() => validateCustomFields({ role: badValue }))
				.to.throw('Value for field role is invalid')
				.with.property('error', 'error-user-registration-custom-field');
		}
	});

	it('accepts valid select option values', () => {
		customFieldsSetting = JSON.stringify({
			role: { type: 'select', options: ['teacher', 'student'], required: true },
		});

		expect(() => validateCustomFields({ role: 'student' })).to.not.throw();
	});

	it('ignores inherited prototype properties when checking required fields', () => {
		customFieldsSetting = JSON.stringify({
			toString: { type: 'text', required: true },
		});

		expect(() => validateCustomFields({}))
			.to.throw('Field toString is required')
			.with.property('error', 'error-user-registration-custom-field');
	});

	it('enforces minLength and maxLength constraints', () => {
		customFieldsSetting = JSON.stringify({
			code: { type: 'text', required: false, minLength: 3, maxLength: 5 },
		});

		expect(() => validateCustomFields({})).to.not.throw();
		expect(() => validateCustomFields({ code: 'ab' }))
			.to.throw('Min length of field code 3')
			.with.property('error', 'error-user-registration-custom-field');
		expect(() => validateCustomFields({ code: 'abcdef' }))
			.to.throw('Max length of field code 5')
			.with.property('error', 'error-user-registration-custom-field');
		expect(() => validateCustomFields({ code: 'abcd' })).to.not.throw();
	});
});
