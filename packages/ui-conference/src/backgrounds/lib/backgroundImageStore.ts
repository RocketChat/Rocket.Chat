import { Emitter } from '@rocket.chat/emitter';

import { deleteBackgroundImage, readBackgroundImages, writeBackgroundImage } from './backgroundImageDatabase.js';
import { prepareBackgroundImage } from './prepareBackgroundImage.js';
import type { BackgroundImage } from '../../devices/BackgroundEffectContext.js';

export type AccountBackgroundImages = { loaded: boolean; images: BackgroundImage[] };

const NOT_LOADED: AccountBackgroundImages = { loaded: false, images: [] };

export const BACKGROUND_IMAGE_LIMIT = 5;

/**
 * Each account's background pictures in this browser. Storage failures are ignored: a picture that could not be saved
 * is still offered until the page is closed.
 */
class BackgroundImageStore extends Emitter<{ change: void }> {
	private accounts = new Map<string, AccountBackgroundImages>();

	private loads = new Map<string, Promise<void>>();

	private adding = new Map<string, number>();

	get(uid: string): AccountBackgroundImages {
		return this.accounts.get(uid) ?? NOT_LOADED;
	}

	private set(uid: string, next: AccountBackgroundImages) {
		this.accounts.set(uid, next);
		this.emit('change');
	}

	/** Read once per page, resolving once read; every later change goes through this store. */
	load(uid: string): Promise<void> {
		let load = this.loads.get(uid);
		if (!load) {
			load = readBackgroundImages(uid)
				.catch(() => [])
				.then((stored) => {
					const images = stored
						.sort((a, b) => a.addedAt - b.addedAt)
						.map(({ id, name, blob }) => ({ id, name, url: URL.createObjectURL(blob) }));
					this.set(uid, { loaded: true, images });
				});
			this.loads.set(uid, load);
		}
		return load;
	}

	/** Rejects a file that is not a picture, and any picture past the limit, counting those still being prepared. */
	async add(uid: string, file: File): Promise<BackgroundImage> {
		await this.load(uid);
		const adding = this.adding.get(uid) ?? 0;
		if (this.get(uid).images.length + adding >= BACKGROUND_IMAGE_LIMIT) {
			throw new Error('No room for another background picture');
		}
		this.adding.set(uid, adding + 1);
		try {
			const blob = await prepareBackgroundImage(file);
			const image: BackgroundImage = { id: crypto.randomUUID(), name: file.name, url: URL.createObjectURL(blob) };
			const current = this.get(uid);
			this.set(uid, { ...current, images: [...current.images, image] });
			void writeBackgroundImage({ uid, id: image.id, name: image.name, blob, addedAt: Date.now() }).catch(() => undefined);
			return image;
		} finally {
			this.adding.set(uid, (this.adding.get(uid) ?? 1) - 1);
		}
	}

	remove(uid: string, id: string) {
		const current = this.get(uid);
		const removed = current.images.find((image) => image.id === id);
		this.set(uid, { ...current, images: current.images.filter((image) => image.id !== id) });
		if (removed) {
			URL.revokeObjectURL(removed.url);
		}
		void deleteBackgroundImage(uid, id).catch(() => undefined);
	}
}

export const backgroundImageStore = new BackgroundImageStore();
