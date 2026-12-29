import { reportMatrixFailure } from './MatrixDiagnostics.js';
import { notifyMatrixBackupComplete, notifyMatrixRecoveryChanged } from './MatrixUse.js';

const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 60_000;

type Job = { delay: number; retryAt: number };

function loadJob(key: string): Job | undefined {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return;
		const saved = JSON.parse(raw);
		if (!Number.isSafeInteger(saved?.delay) || !Number.isSafeInteger(saved.retryAt)) return;
		const delay = Math.min(MAX_RETRY_MS, Math.max(0, saved.delay));
		return { delay, retryAt: Math.min(saved.retryAt, Date.now() + delay) };
	} catch (error) {
		if (!(error instanceof DOMException || error instanceof SyntaxError)) throw error;
	}
}

export class MatrixBackupQueue {
	private readonly key: string;

	private job?: Job;

	private timer?: number;

	private dirty = false;

	private closed = false;

	private attempt?: Promise<void>;

	private tail = Promise.resolve();

	constructor(
		store: string,
		private readonly work: () => Promise<void>,
	) {
		this.key = `${store}:backup-retry`;
		this.job = loadJob(this.key);
	}

	private save(job?: Job): void {
		this.job = job;
		try {
			if (job) localStorage.setItem(this.key, JSON.stringify(job));
			else localStorage.removeItem(this.key);
		} catch (error) {
			// A storage quota or policy must not prevent a backup while this login is open.
			if (!(error instanceof DOMException)) throw error;
		}
	}

	status(): { retryAt?: number; pending: boolean } {
		const retryAt = this.job?.retryAt;
		return { pending: Boolean(this.job), ...(retryAt && !this.attempt && { retryAt }) };
	}

	// Enrollment must also cover a crash between a key write and its notification.
	start(): void {
		if (this.closed || this.attempt) return;
		if (!this.job) this.save({ delay: 0, retryAt: 0 });
		this.arm();
	}

	schedule(): void {
		if (this.attempt) {
			this.dirty = true;
			return;
		}
		this.start();
	}

	private readonly arm = (): void => {
		if (!this.job || this.closed || this.attempt || this.timer !== undefined) return;
		if (!navigator.onLine) {
			window.addEventListener('online', this.arm, { once: true });
			return;
		}
		this.timer = window.setTimeout(
			() => {
				this.timer = undefined;
				if (!navigator.onLine) return this.arm();
				void this.runNow();
			},
			Math.max(0, this.job.retryAt - Date.now()),
		);
	};

	private disarm(): void {
		window.removeEventListener('online', this.arm);
		window.clearTimeout(this.timer);
		this.timer = undefined;
	}

	// Manual requests bypass backoff but never overlap a running upload, even across a reset.
	runNow(): Promise<void> {
		if (this.closed) return Promise.reject(new Error('Matrix backup queue is closed'));
		if (this.attempt) return this.attempt;
		this.disarm();
		if (!this.job) this.save({ delay: 0, retryAt: 0 });
		this.dirty = false;
		const attempt: Promise<void> = this.tail.then(() => {
			if (this.attempt !== attempt) throw new Error('Matrix backup cancelled');
			return this.work();
		});
		this.attempt = attempt;
		this.tail = attempt.then(
			() => this.finish(attempt, true),
			() => this.finish(attempt, false),
		);
		return attempt;
	}

	private finish(attempt: Promise<void>, success: boolean): void {
		if (this.attempt !== attempt || !this.job) return;
		this.attempt = undefined;
		if (success) {
			this.save(this.dirty ? { delay: 0, retryAt: 0 } : undefined);
			if (!this.dirty) notifyMatrixBackupComplete(this.key);
		} else {
			const delay = Math.min(MAX_RETRY_MS, this.job.delay * 2 || FIRST_RETRY_MS);
			this.save({ delay, retryAt: Date.now() + delay });
			// Surface a stalled upload once, without fetching the inventory on every retry.
			if (delay === FIRST_RETRY_MS) notifyMatrixRecoveryChanged();
			if (delay === MAX_RETRY_MS) reportMatrixFailure('backupStalled');
		}
		this.arm();
	}

	close(): void {
		this.closed = true;
		this.attempt = undefined;
		this.disarm();
	}

	clear(): void {
		if (this.closed) return;
		this.attempt = undefined;
		this.disarm();
		this.save();
	}
}
