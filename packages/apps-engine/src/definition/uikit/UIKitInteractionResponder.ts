import type { IUIKitErrorInteractionParam } from '../accessors/IUIController';
import type {
	IUIKitBlockSuggestionResponse,
	IUIKitComposerInsertResponse,
	IUIKitComposerQuoteResponse,
	IUIKitContextualBarResponse,
	IUIKitErrorResponse,
	IUIKitModalClearResponse,
	IUIKitModalCloseResponse,
	IUIKitModalResponse,
	IUIKitResponse,
} from './IUIKitInteractionType';
import { UIKitInteractionType } from './IUIKitInteractionType';
import type { IUIKitSurface } from './IUIKitSurface';
import type { IUIKitBaseIncomingInteraction } from './UIKitIncomingInteractionTypes';
import {
	formatContextualBarInteraction,
	formatModalClearInteraction,
	formatModalCloseInteraction,
	formatModalInteraction,
} from './UIKitInteractionPayloadFormatter';

export type IUIKitModalViewParam = Omit<IUIKitSurface, 'appId' | 'id' | 'type'> & Partial<Pick<IUIKitSurface, 'id'>>;
export type IUIKitContextualBarViewParam = Omit<IUIKitSurface, 'appId' | 'id' | 'type'> & Partial<Pick<IUIKitSurface, 'id'>>;

export class UIKitInteractionResponder {
	constructor(private readonly baseContext: IUIKitBaseIncomingInteraction) {}

	public successResponse(): IUIKitResponse {
		return {
			success: true,
		};
	}

	public errorResponse(): IUIKitResponse {
		return {
			success: false,
		};
	}

	public openModalViewResponse(viewData: IUIKitModalViewParam): IUIKitModalResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatModalInteraction(viewData, { appId, triggerId, type: UIKitInteractionType.MODAL_OPEN }),
		};
	}

	public updateModalViewResponse(viewData: IUIKitModalViewParam): IUIKitModalResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatModalInteraction(viewData, { appId, triggerId, type: UIKitInteractionType.MODAL_UPDATE }),
		};
	}

	/** Opens a modal on top of the one the user has open; an app keeps at most 3 stacked, beyond that the top one is replaced. */
	public pushModalViewResponse(viewData: IUIKitModalViewParam): IUIKitModalResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatModalInteraction(viewData, { appId, triggerId, type: UIKitInteractionType.MODAL_PUSH }),
		};
	}

	/** Closes every modal the app has open. */
	public clearModalViewsResponse(): IUIKitModalClearResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return { success: true, ...formatModalClearInteraction({ appId, triggerId, type: UIKitInteractionType.MODAL_CLEAR }) };
	}

	/** Closes the modal with the given id, or the one the interaction came from when no id is given. */
	public closeModalViewResponse(viewId?: string): IUIKitModalCloseResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatModalCloseInteraction(viewId, { appId, triggerId, type: UIKitInteractionType.MODAL_CLOSE }),
		};
	}

	public openContextualBarViewResponse(viewData: IUIKitContextualBarViewParam): IUIKitContextualBarResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatContextualBarInteraction(viewData, { appId, triggerId, type: UIKitInteractionType.CONTEXTUAL_BAR_OPEN }),
		};
	}

	public updateContextualBarViewResponse(viewData: IUIKitContextualBarViewParam): IUIKitContextualBarResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			success: true,
			...formatContextualBarInteraction(viewData, { appId, triggerId, type: UIKitInteractionType.CONTEXTUAL_BAR_UPDATE }),
		};
	}

	/**
	 * Fills the composer of the room the user interacted in; the user reviews the text and sends it.
	 * `mode` is `replace` (the default) to replace what the composer has, or `append` to add to it.
	 * `append` adds the text at the end. The text goes to the composer of the thread when the interaction came from a
	 * message of a thread, and to the main composer of the room otherwise.
	 * An interaction that did not happen in a room, such as one from the user dropdown, has no composer: the response
	 * is then `{ success: false }`, which the client ignores.
	 */
	public composerInsertResponse({
		text,
		mode,
	}: {
		text: string;
		mode?: 'replace' | 'append';
	}): IUIKitComposerInsertResponse | IUIKitResponse {
		const { appId, triggerId = '' } = this.baseContext;
		const target = this.composerTarget();

		if (!target) {
			return this.errorResponse();
		}

		return {
			success: true,
			type: UIKitInteractionType.COMPOSER_INSERT,
			appId,
			triggerId,
			...target,
			text,
			...(mode && { mode }),
		};
	}

	/**
	 * Quotes a message of the room the user interacted in in the composer; the user reviews and sends it.
	 * Like `composerInsertResponse`, it is `{ success: false }` when the interaction did not happen in a room.
	 */
	public composerQuoteResponse({ messageId }: { messageId: string }): IUIKitComposerQuoteResponse | IUIKitResponse {
		const { appId, triggerId = '' } = this.baseContext;
		const target = this.composerTarget();

		if (!target) {
			return this.errorResponse();
		}

		return {
			success: true,
			type: UIKitInteractionType.COMPOSER_QUOTE,
			appId,
			triggerId,
			...target,
			mid: messageId,
		};
	}

	private composerTarget(): { rid: string; tmid?: string } | undefined {
		const { room, threadId } = this.baseContext;

		if (!room) {
			return undefined;
		}

		return { rid: room.id, ...(threadId && { tmid: threadId }) };
	}

	public optionsResponse({ options, option_groups }: IUIKitBlockSuggestionResponse): IUIKitBlockSuggestionResponse {
		return {
			...(options && { options }),
			...(option_groups && { option_groups }),
		};
	}

	public viewErrorResponse(errorInteraction: IUIKitErrorInteractionParam): IUIKitErrorResponse {
		const { appId, triggerId = '' } = this.baseContext;

		return {
			appId,
			triggerId,
			success: false,
			type: UIKitInteractionType.ERRORS,
			viewId: errorInteraction.viewId,
			errors: errorInteraction.errors,
		};
	}
}
