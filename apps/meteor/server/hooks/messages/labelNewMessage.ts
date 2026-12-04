import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISecurityLabel, IUser, SecurityLabelledFields } from '@rocket.chat/core-typings';
import { makeFunction } from '@rocket.chat/patch-injection';

const refuseQuotes = (quoted: ISecurityLabel[]): void => {
	if (quoted.length) {
		throw new ClientSafeError(
			'error-security-label-quote-not-allowed',
			'A message without a security label cannot quote labelled messages',
		);
	}
};

/**
 * Decides the security label of a new message from the one its sender chose, if any, and the labels of the messages it
 * quotes. Messages stay unlabelled on CE, so they cannot carry labelled content.
 */
export const labelNewMessage = makeFunction(
	async (
		_label: unknown,
		_rid: string,
		_sender: Pick<IUser, '_id' | 'username'>,
		quoted: ISecurityLabel[],
	): Promise<Partial<SecurityLabelledFields>> => {
		refuseQuotes(quoted);
		return {};
	},
);

/**
 * Refuses an edit that would weaken the label of a message. On CE no one is cleared for a label, so labelled messages
 * are not edited and messages do not quote labelled ones.
 */
export const checkMessageEdit = makeFunction(
	async (label: ISecurityLabel | undefined, _editorId: IUser['_id'], quoted: ISecurityLabel[]): Promise<void> => {
		if (label) {
			throw new ClientSafeError('error-security-labels-unavailable', 'Security labels are unavailable');
		}
		refuseQuotes(quoted);
	},
);
