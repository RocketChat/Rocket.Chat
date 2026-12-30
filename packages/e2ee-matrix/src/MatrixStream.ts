import { MatrixLocalKeysError } from './MatrixLocalKeys.js';

const COALESCE = 100;
const MAX_BACKOFF = 60_000;

// A notification is only a hint. Resume from the last applied cursor after a lost hint or a reconnect.
export class MatrixStream {
	private timer?: number;

	private running = false;

	private dirty = false;

	private closed = false;

	private retry = 0;

	constructor(private readonly drain: () => Promise<'idle' | 'pending' | 'stop'>) {}

	private schedule(delay: number): void {
		clearTimeout(this.timer);
		this.timer = window.setTimeout(this.flush, delay);
	}

	wake = (): void => {
		if (this.closed || this.dirty) return;
		this.dirty = true;
		if (!this.running && !this.retry) this.schedule(COALESCE);
	};

	reconnect = (): void => {
		if (this.closed) return;
		this.dirty = false;
		this.retry = 0;
		this.wake();
	};

	private readonly flush = async (): Promise<void> => {
		if (this.closed || !navigator.onLine) return;
		this.running = true;
		this.dirty = false;
		let result: 'idle' | 'pending' | 'stop';
		try {
			result = await this.drain();
		} catch (error) {
			result = error instanceof MatrixLocalKeysError ? 'stop' : 'pending';
		} finally {
			this.running = false;
		}
		if (this.closed) return;
		if (result === 'stop') {
			this.retry = 0;
			return;
		}
		if (result === 'pending') {
			this.retry = Math.min(MAX_BACKOFF, this.retry * 2 || 1000);
			this.schedule(this.retry);
			return;
		}
		this.retry = 0;
		this.schedule(this.dirty ? COALESCE : 120_000 + Math.random() * 30_000);
	};

	close(): void {
		this.closed = true;
		clearTimeout(this.timer);
	}
}
