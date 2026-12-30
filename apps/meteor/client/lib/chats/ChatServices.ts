import type { IUser } from '@rocket.chat/core-typings';
import type { ModalContextValue, RouterContextValue, ServerContextValue, ToastMessagesContextValue } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';

/** What a chat needs from the app around it, always answering with the current value. */
export type ChatServices = {
	readonly callEndpoint: ServerContextValue['callEndpoint'];
	readonly dispatchToastMessage: ToastMessagesContextValue['dispatch'];
	readonly setModal: ModalContextValue['modal']['setModal'];
	readonly router: Pick<RouterContextValue, 'getSearchParameters'>;
	readonly t: TFunction;
	getSetting(id: string, fallback: boolean): boolean;
	getSetting(id: string, fallback: number): number;
	hasPermission(permission: string, scope?: string): boolean;
	hasAtLeastOnePermission(permissions: string[], scope?: string): boolean;
	getUser(): IUser | null;
};
