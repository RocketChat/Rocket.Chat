import type { DistributiveOmit } from '@rocket.chat/core-typings';
import type * as UiKit from '@rocket.chat/ui-kit';
import { createContext } from 'react';

export type ComposerServerInteraction = Extract<UiKit.ServerInteraction, { type: 'composer.insert' | 'composer.quote' }>;

/**
 * An action manager is responsible for handling interactions with the UiKit.
 */
export interface IActionManager {
	on(eventName: 'composer', listener: (interaction: ComposerServerInteraction) => void): void;
	on(viewId: string, listener: (data: any) => void): void;
	on(eventName: 'busy', listener: ({ busy }: { busy: boolean }) => void): void;
	off(eventName: 'composer', listener: (interaction: ComposerServerInteraction) => void): void;
	off(viewId: string, listener: (data: any) => any): void;
	off(eventName: 'busy', listener: ({ busy }: { busy: boolean }) => void): void;
	notifyBusy(): void;
	notifyIdle(): void;
	generateTriggerId(appId: string | undefined): string;
	emitInteraction(appId: string, userInteraction: DistributiveOmit<UiKit.UserInteraction, 'triggerId'>): Promise<void>;
	suggestOptions(
		appId: string,
		interaction: DistributiveOmit<UiKit.BlockSuggestionUserInteraction, 'triggerId'>,
	): Promise<UiKit.BlockSuggestionResponse>;
	handleServerInteraction(interaction: UiKit.ServerInteraction): UiKit.ServerInteraction['type'] | undefined;
	getInteractionPayloadByViewId(viewId: UiKit.ContextualBarView['id']):
		| {
				view: UiKit.ContextualBarView;
		  }
		| undefined;
	openView(surface: 'modal', view: UiKit.ModalView): void;
	openView(surface: 'banner', view: UiKit.BannerView): void;
	openView(surface: 'contextual_bar', view: UiKit.ContextualBarView): void;
	clearModals(appId: string): void;
	// oxlint-disable-next-line @typescript-eslint/no-duplicate-type-constituents
	disposeView(viewId: UiKit.ModalView['id'] | UiKit.BannerView['viewId'] | UiKit.ContextualBarView['id']): void;
}

export const ActionManagerContext = createContext<IActionManager | undefined>(undefined);
