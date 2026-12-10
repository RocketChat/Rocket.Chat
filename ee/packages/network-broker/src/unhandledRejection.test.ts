import { handleUnhandledRejection } from './unhandledRejection';

describe('handleUnhandledRejection', () => {
	const originalEnv = process.env;

	beforeEach(() => {
		process.env = { ...originalEnv, NODE_ENV: 'production' };
		delete process.env.TEST_MODE;
		delete process.env.EXIT_UNHANDLEDPROMISEREJECTION;
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
	});

	afterEach(() => {
		process.env = originalEnv;
		jest.restoreAllMocks();
	});

	it('should log the error and keep the process running', () => {
		const error = new Error('MAX_PAYLOAD_EXCEEDED');

		handleUnhandledRejection(error);

		expect(console.error).toHaveBeenCalledWith(error);
		expect(process.exit).not.toHaveBeenCalled();
	});

	it.each([
		['EXIT_UNHANDLEDPROMISEREJECTION', 'true'],
		['TEST_MODE', 'true'],
		['NODE_ENV', 'development'],
	])('should exit the process when %s is %s', (name, value) => {
		process.env[name] = value;

		handleUnhandledRejection(new Error('boom'));

		expect(process.exit).toHaveBeenCalledWith(1);
	});
});
