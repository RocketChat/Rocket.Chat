import { sandboxFramedResponse } from './sandboxFramedResponse';

const run = (destination?: string) => {
	const req = { get: jest.fn((name: string) => (name === 'sec-fetch-dest' ? destination : undefined)) };
	const res = { append: jest.fn() };
	sandboxFramedResponse(req, res);
	return res.append;
};

const policyOf = (append: jest.Mock) => append.mock.calls.find(([name]) => name === 'Content-Security-Policy')?.[1];

it.each(['iframe', 'frame', 'object', 'embed', 'empty'])('sandboxes responses for %s without allow-same-origin', (destination) => {
	const policy = policyOf(run(destination));

	expect(policy).toMatch(/^sandbox /);
	expect(policy).toContain('allow-scripts');
	expect(policy).not.toContain('allow-same-origin');
	expect(policy).not.toContain('allow-popups-to-escape-sandbox');
});

it.each([undefined, 'document'])('leaves top-level responses (%s) unsandboxed', (destination) => {
	expect(policyOf(run(destination))).toBeUndefined();
});

it.each([undefined, 'document', 'iframe'])('varies every response (%s) on Sec-Fetch-Dest', (destination) => {
	expect(run(destination)).toHaveBeenCalledWith('Vary', 'Sec-Fetch-Dest');
});
