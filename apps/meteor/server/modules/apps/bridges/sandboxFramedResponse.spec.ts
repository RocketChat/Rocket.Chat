import { sandboxFramedResponse } from './sandboxFramedResponse';

const run = (destination?: string) => {
	const req = { get: jest.fn((name: string) => (name === 'sec-fetch-dest' ? destination : undefined)) };
	const res = { append: jest.fn() };
	sandboxFramedResponse(req, res);
	return res.append;
};

it.each(['iframe', 'frame'])('sandboxes responses loaded as %s without allow-same-origin', (destination) => {
	const append = run(destination);

	expect(append).toHaveBeenCalledTimes(1);
	const [name, policy] = append.mock.calls[0];
	expect(name).toBe('Content-Security-Policy');
	expect(policy).toMatch(/^sandbox /);
	expect(policy).toContain('allow-scripts');
	expect(policy).not.toContain('allow-same-origin');
});

it.each([undefined, 'document', 'empty'])('leaves responses for %s alone', (destination) => {
	expect(run(destination)).not.toHaveBeenCalled();
});
