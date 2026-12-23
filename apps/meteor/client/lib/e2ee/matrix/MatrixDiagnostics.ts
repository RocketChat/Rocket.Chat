import type { MatrixDiagnosticReport } from '@rocket.chat/rest-typings';

type Report = (flags: MatrixDiagnosticReport) => Promise<void>;
let report: Report | undefined;
let pending: MatrixDiagnosticReport | undefined;
let timer: number | undefined;
let nextReport = 0;

export function configureMatrixDiagnostics(send?: Report) {
	if (send === report) return;
	window.clearTimeout(timer);
	timer = undefined;
	pending = undefined;
	nextReport = 0;
	report = send;
}

// Diagnostics must never delay recovery, persist across logins or retry a failed submission.
export function reportMatrixFailure(kind: keyof MatrixDiagnosticReport) {
	if (!report) return;
	pending ??= {};
	pending[kind] = true;
	if (timer !== undefined) return;
	timer = window.setTimeout(
		() => {
			timer = undefined;
			const flags = pending;
			pending = undefined;
			if (!flags || !report) return;
			nextReport = Date.now() + 60_000;
			void report(flags).catch(() => undefined);
		},
		Math.max(1000, nextReport - Date.now()),
	);
}
