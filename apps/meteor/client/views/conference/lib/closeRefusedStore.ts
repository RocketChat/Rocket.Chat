import { Emitter } from '@rocket.chat/emitter';

/** Whether the browser refused to close the call window. It never takes that back, so neither does this. */
class CloseRefusedStore extends Emitter<{ update: void }> {
	private refused = false;

	refuse = (): void => {
		this.refused = true;
		this.emit('update');
	};

	subscribe = (cb: () => void): (() => void) => this.on('update', cb);

	getSnapshot = (): boolean => this.refused;
}

export const closeRefusedStore = new CloseRefusedStore();
