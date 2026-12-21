import { PasswordPolicy, PasswordPolicyError } from './index.js';

describe('Password tests with default options', () => {
	it('should allow all passwords', () => {
		const passwordPolicy = new PasswordPolicy({ throwError: false });
		expect(passwordPolicy.validate(null as any)).toBe(false);
		expect(passwordPolicy.validate(undefined as any)).toBe(false);
		expect(passwordPolicy.validate('')).toBe(false);
		expect(passwordPolicy.validate('            ')).toBe(false);
		expect(passwordPolicy.validate('a')).toBe(true);
		expect(passwordPolicy.validate('aaaaaaaaa')).toBe(true);
	});
});

describe('Password tests with options', () => {
	it('should not allow non string or empty', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			throwError: false,
		});
		expect(passwordPolicy.validate(null as any)).toBe(false);
		expect(passwordPolicy.validate(undefined as any)).toBe(false);
		expect(passwordPolicy.validate(1 as any)).toBe(false);
		expect(passwordPolicy.validate(true as any)).toBe(false);
		expect(passwordPolicy.validate(new Date() as any)).toBe(false);
		expect(passwordPolicy.validate(new Function() as any)).toBe(false);
		expect(passwordPolicy.validate('')).toBe(false);
	});

	it('should restrict by minLength', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			minLength: 5,
			throwError: false,
		});

		expect(passwordPolicy.validate('1')).toBe(false);
		expect(passwordPolicy.validate('1234')).toBe(false);
		expect(passwordPolicy.validate('12345')).toBe(true);
		expect(passwordPolicy.validate('     ')).toBe(false);
	});

	it('should restrict by maxLength', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			maxLength: 5,
			throwError: false,
		});

		expect(passwordPolicy.validate('1')).toBe(true);
		expect(passwordPolicy.validate('12345')).toBe(true);
		expect(passwordPolicy.validate('123456')).toBe(false);
		expect(passwordPolicy.validate('      ')).toBe(false);
	});

	it('should allow repeated characters', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			forbidRepeatingCharacters: false,
			throwError: false,
		});

		expect(passwordPolicy.validate('1')).toBe(true);
		expect(passwordPolicy.validate('12345')).toBe(true);
		expect(passwordPolicy.validate('123456')).toBe(true);
		expect(passwordPolicy.validate('      ')).toBe(false);
		expect(passwordPolicy.validate('11111111111111')).toBe(true);
	});

	it('should restrict repeated characters', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			forbidRepeatingCharacters: true,
			forbidRepeatingCharactersCount: 3,
			throwError: false,
		});

		expect(passwordPolicy.validate('1')).toBe(true);
		expect(passwordPolicy.validate('11')).toBe(true);
		expect(passwordPolicy.validate('111')).toBe(true);
		expect(passwordPolicy.validate('1111')).toBe(false);
		expect(passwordPolicy.validate('     ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(true);
	});

	it('should restrict repeated characters customized', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			forbidRepeatingCharacters: true,
			forbidRepeatingCharactersCount: 5,
			throwError: false,
		});

		expect(passwordPolicy.validate('1')).toBe(true);
		expect(passwordPolicy.validate('11')).toBe(true);
		expect(passwordPolicy.validate('111')).toBe(true);
		expect(passwordPolicy.validate('1111')).toBe(true);
		expect(passwordPolicy.validate('11111')).toBe(true);
		expect(passwordPolicy.validate('111111')).toBe(false);
		expect(passwordPolicy.validate('      ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(true);
	});

	it('should contain one lowercase', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			mustContainAtLeastOneLowercase: true,
			throwError: false,
		});

		expect(passwordPolicy.validate('a')).toBe(true);
		expect(passwordPolicy.validate('aa')).toBe(true);
		expect(passwordPolicy.validate('A')).toBe(false);
		expect(passwordPolicy.validate('   ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(false);
		expect(passwordPolicy.validate('AAAAA')).toBe(false);
		expect(passwordPolicy.validate('AAAaAAA')).toBe(true);
	});

	it('should contain one uppercase', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			mustContainAtLeastOneUppercase: true,
			throwError: false,
		});

		expect(passwordPolicy.validate('a')).toBe(false);
		expect(passwordPolicy.validate('aa')).toBe(false);
		expect(passwordPolicy.validate('A')).toBe(true);
		expect(passwordPolicy.validate('   ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(false);
		expect(passwordPolicy.validate('AAAAA')).toBe(true);
		expect(passwordPolicy.validate('AAAaAAA')).toBe(true);
	});

	it('should contain one number', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			mustContainAtLeastOneNumber: true,
			throwError: false,
		});

		expect(passwordPolicy.validate('a')).toBe(false);
		expect(passwordPolicy.validate('aa')).toBe(false);
		expect(passwordPolicy.validate('A')).toBe(false);
		expect(passwordPolicy.validate('   ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(true);
		expect(passwordPolicy.validate('AAAAA')).toBe(false);
		expect(passwordPolicy.validate('AAAaAAA')).toBe(false);
		expect(passwordPolicy.validate('AAAa1AAA')).toBe(true);
	});

	it('should contain one special character', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			mustContainAtLeastOneSpecialCharacter: true,
			throwError: false,
		});

		expect(passwordPolicy.validate('a')).toBe(false);
		expect(passwordPolicy.validate('aa')).toBe(false);
		expect(passwordPolicy.validate('A')).toBe(false);
		expect(passwordPolicy.validate('   ')).toBe(false);
		expect(passwordPolicy.validate('123456')).toBe(false);
		expect(passwordPolicy.validate('AAAAA')).toBe(false);
		expect(passwordPolicy.validate('AAAaAAA')).toBe(false);
		expect(passwordPolicy.validate('AAAa1AAA')).toBe(false);
		expect(passwordPolicy.validate('AAAa@AAA')).toBe(true);
	});
});

describe('Password Policy', () => {
	it('should return a correct password policy', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
			throwError: false,
			minLength: 10,
			maxLength: 20,
			forbidRepeatingCharacters: true,
			forbidRepeatingCharactersCount: 4,
			mustContainAtLeastOneLowercase: true,
			mustContainAtLeastOneUppercase: true,
			mustContainAtLeastOneNumber: true,
			mustContainAtLeastOneSpecialCharacter: true,
		});

		const policy = passwordPolicy.getPasswordPolicy();

		expect(policy).toEqual({
			enabled: true,
			policy: [
				['get-password-policy-minLength', { minLength: 10 }],
				['get-password-policy-maxLength', { maxLength: 20 }],
				['get-password-policy-forbidRepeatingCharacters'],
				['get-password-policy-forbidRepeatingCharactersCount', { forbidRepeatingCharactersCount: 4 }],
				['get-password-policy-mustContainAtLeastOneLowercase'],
				['get-password-policy-mustContainAtLeastOneUppercase'],
				['get-password-policy-mustContainAtLeastOneNumber'],
				['get-password-policy-mustContainAtLeastOneSpecialCharacter'],
			],
		});
	});

	it('should return correct values if policy is disabled', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: false,
		});

		const policy = passwordPolicy.getPasswordPolicy();

		expect(policy.enabled).toBe(false);
		expect(policy.policy.length).toBe(0);
	});

	it('should return correct values if policy is enabled but no specifiers exists', () => {
		const passwordPolicy = new PasswordPolicy({
			enabled: true,
		});

		const policy = passwordPolicy.getPasswordPolicy();

		expect(policy.enabled).toBe(true);
		// even when no policy is specified, forbidRepeatingCharactersCount is still configured
		// since its default value is 3
		expect(policy.policy.length).toBe(1);
	});
});

describe('Password validation messages', () => {
	it('should return no messages when the policy is disabled, even with configured rules', () => {
		const passwordPolicy = new PasswordPolicy({ enabled: false, minLength: 5, mustContainAtLeastOneNumber: true });

		expect(passwordPolicy.sendValidationMessage('a')).toEqual([]);
	});

	it('should return no messages when no rules are enabled', () => {
		const passwordPolicy = new PasswordPolicy({ enabled: true });

		expect(passwordPolicy.sendValidationMessage('a')).toEqual([]);
	});

	it.each([
		['', false, true],
		['a', true, true],
		['ab', true, false],
	])('should report inclusive length limits for %j', (password, minValid, maxValid) => {
		const passwordPolicy = new PasswordPolicy({ enabled: true, minLength: 1, maxLength: 1 });

		expect(passwordPolicy.sendValidationMessage(password)).toEqual([
			{ name: 'get-password-policy-minLength', limit: 1, isValid: minValid },
			{ name: 'get-password-policy-maxLength', limit: 1, isValid: maxValid },
		]);
	});
});

describe('Password validation messages with all rules enabled', () => {
	const passwordPolicy = new PasswordPolicy({
		enabled: true,
		minLength: 1,
		maxLength: 5,
		forbidRepeatingCharacters: true,
		mustContainAtLeastOneLowercase: true,
		mustContainAtLeastOneUppercase: true,
		mustContainAtLeastOneNumber: true,
		mustContainAtLeastOneSpecialCharacter: true,
	});

	it.each([
		[null, false, true, true, false, false, false, false],
		[undefined, false, true, true, false, false, false, false],
		['', false, true, true, false, false, false, false],
		['Aa1!', true, true, true, true, true, true, true],
		['aaaaaa', true, false, false, true, false, false, false],
	])(
		'should return the expected validation messages for %p',
		(password, minValid, maxValid, repeatsValid, lowerValid, upperValid, numberValid, specialValid) => {
			expect(passwordPolicy.sendValidationMessage(password)).toEqual([
				{ name: 'get-password-policy-minLength', limit: 1, isValid: minValid },
				{ name: 'get-password-policy-maxLength', limit: 5, isValid: maxValid },
				{ name: 'get-password-policy-forbidRepeatingCharactersCount', limit: 3, isValid: repeatsValid },
				{ name: 'get-password-policy-mustContainAtLeastOneLowercase', isValid: lowerValid },
				{ name: 'get-password-policy-mustContainAtLeastOneUppercase', isValid: upperValid },
				{ name: 'get-password-policy-mustContainAtLeastOneNumber', isValid: numberValid },
				{ name: 'get-password-policy-mustContainAtLeastOneSpecialCharacter', isValid: specialValid },
			]);
		},
	);

	it.each([null, undefined, ''])('should return no messages for %p when the policy is disabled', (input) => {
		expect(new PasswordPolicy({ enabled: false, minLength: 5 }).sendValidationMessage(input)).toEqual([]);
	});
});

describe('Password policy errors', () => {
	it('should throw a PasswordPolicyError for an empty password by default', () => {
		const passwordPolicy = new PasswordPolicy({});

		expect(() => passwordPolicy.validate('')).toThrow(PasswordPolicyError);
		expect(() => passwordPolicy.validate('')).toThrow(
			expect.objectContaining({
				name: 'PasswordPolicyError',
				message: "The password provided does not meet the server's password policy.",
				error: 'error-password-policy-not-met',
				details: undefined,
			}),
		);
	});

	it('should include every failed rule in the thrown error', () => {
		const passwordPolicy = new PasswordPolicy({ enabled: true, minLength: 5, mustContainAtLeastOneNumber: true });

		expect(() => passwordPolicy.validate('abc')).toThrow(
			expect.objectContaining({
				message: "The password provided does not meet the server's password policy.",
				error: 'error-password-policy-not-met',
				details: [
					{
						error: 'error-password-policy-not-met-minLength',
						message: 'The password does not meet the minimum length password policy.',
					},
					{
						error: 'error-password-policy-not-met-oneNumber',
						message: 'The password does not contain at least one numerical character which is against the password policy.',
					},
				],
			}),
		);
	});
});
