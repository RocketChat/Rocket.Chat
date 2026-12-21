import type { DDPSDK } from '../src';

// Checked by `yarn typecheck`; the body never runs.
const typeAssertions = (sdk: DDPSDK) => {
	// @ts-expect-error resetPassword resolves with the new login token
	const number: Promise<number> = sdk.client.callAsync('resetPassword', 'token', 'password');
	const token: Promise<{ token: string }> = sdk.client.callAsync('resetPassword', 'token', 'password');
	const untyped: Promise<any> = sdk.client.callAsync('not-a-typed-method', 1, 2);
	// @ts-expect-error resetPassword takes a string token
	const wrongParams = sdk.client.callAsync('resetPassword', 123, 'password');
	// @ts-expect-error sdk.call is typed like callAsync
	const wrongCall: Promise<number> = sdk.call('resetPassword', 'token', 'password');

	const received: [string, boolean][] = [];
	sdk.stream('notify-room', 'rid/typing', (username, typing) => {
		received.push([username, typing]);
		// @ts-expect-error the second argument is the boolean typing flag
		received.push([typing, username]);
	});

	return [number, token, untyped, wrongParams, wrongCall, received];
};

it('keeps the type assertions in the typecheck', () => {
	expect(typeof typeAssertions).toBe('function');
});
