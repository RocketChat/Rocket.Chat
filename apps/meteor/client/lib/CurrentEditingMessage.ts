import { clearHighlightMessage } from '../views/room/MessageList/providers/messageHighlightSubscription';
import type { ChatAPI, SubmittedEdit } from './chats/ChatAPI';

export class CurrentEditingMessage {
	private lock = false;

	private mid?: string;

	private queue: {
		resolve: (release: () => void) => void;
	}[] = [];

	private chat: ChatAPI;

	constructor(chat: ChatAPI) {
		this.chat = chat;
	}

	public reset = async () => {
		return this.runExclusive(async () => {
			if (!this.chat.composer || !this.mid) {
				return false;
			}

			const message = await this.chat.data.findMessageByID(this.mid);

			if (this.chat.composer.text !== message?.msg) {
				this.chat.composer.setText(message?.msg ?? '');
				return true;
			}

			return false;
		});
	};

	public stop = async (submitted?: SubmittedEdit) => {
		await this.runExclusive(async () => {
			if (!this.mid) {
				return;
			}

			const { composer } = this.chat;
			if (submitted) {
				// A late acknowledgement must not erase a new draft or save a stale revision for the next edit.
				if (this.mid !== submitted.mid || composer !== submitted.composer || composer.text !== submitted.text) return;
				composer.clear();
				await this.chat.data.discardDraft(this.mid);
			} else if (composer) {
				const message = await this.chat.data.findMessageByID(this.mid);
				const draft = composer.text;

				if (draft === message?.msg) {
					await this.chat.data.discardDraft(this.mid);
				} else {
					await this.chat.data.saveDraft(this.mid, (await this.chat.data.getDraft(this.mid)) || draft);
				}
			}

			composer?.setEditingMode(false);

			this.mid = undefined;
			clearHighlightMessage();
		});
	};

	public cancel = async () => {
		await this.runExclusive(async () => {
			if (!this.mid) {
				return;
			}

			await this.chat.data.discardDraft(this.mid);
			this.chat.composer?.setText((await this.chat.data.getDraft(undefined)) ?? '');
		});
	};

	private acquire = async () => {
		return new Promise<() => void>((resolve) => {
			this.queue.push({ resolve });
			this.dispatch();
		});
	};

	private dispatch() {
		if (this.lock) {
			return;
		}

		const next = this.queue.shift();

		if (!next) {
			return;
		}

		this.lock = true;
		next.resolve(this.buildRelease());
	}

	private buildRelease = () => {
		return async () => {
			this.lock = false;
			this.dispatch();
		};
	};

	public getMID() {
		return this.mid;
	}

	public setMID(mid: string) {
		this.mid = mid;
	}

	private async runExclusive<T>(callback: () => Promise<T>) {
		const release = await this.acquire();

		try {
			return await callback();
		} finally {
			release();
		}
	}
}
