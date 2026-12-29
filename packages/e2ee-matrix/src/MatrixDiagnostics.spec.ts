import { configureMatrixDiagnostics, reportMatrixFailure } from './MatrixDiagnostics.js';

beforeEach(() => {
	jest.useFakeTimers();
});

afterEach(() => {
	configureMatrixDiagnostics();
	jest.useRealTimers();
});

it('bounds reports to one per minute and never retries a failed report', async () => {
	const submit = jest.fn(async () => undefined).mockRejectedValueOnce(new Error('offline'));
	configureMatrixDiagnostics(submit);
	reportMatrixFailure('backupStalled');
	configureMatrixDiagnostics(submit);
	await jest.advanceTimersByTimeAsync(1000);
	for (let i = 0; i < 100; i++) reportMatrixFailure('decryptFailed');
	await jest.advanceTimersByTimeAsync(59_999);
	expect(submit.mock.calls).toEqual([[{ backupStalled: true }]]);
	await jest.advanceTimersByTimeAsync(120_000);
	expect(submit.mock.calls).toEqual([[{ backupStalled: true }], [{ decryptFailed: true }]]);
});

it('discards disabled and unflushed signals instead of reporting them under a new login', async () => {
	const old = jest.fn(async () => undefined);
	const current = jest.fn(async () => undefined);
	reportMatrixFailure('backupStalled');
	configureMatrixDiagnostics(old);
	await jest.advanceTimersByTimeAsync(1000);
	reportMatrixFailure('decryptFailed');
	configureMatrixDiagnostics();
	configureMatrixDiagnostics(current);
	reportMatrixFailure('backupStalled');
	await jest.advanceTimersByTimeAsync(60_000);
	expect(old).not.toHaveBeenCalled();
	expect(current.mock.calls).toEqual([[{ backupStalled: true }]]);
});
