import { roomTakesSecurityLabels } from '@rocket.chat/core-typings';
import type { IMessage, IRoom, ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';
import { isTruthy } from '@rocket.chat/tools';
import { useSetting } from '@rocket.chat/ui-contexts';

import { combineQuotedLabels, useSecurityLabelOptions } from '../../../../components/ABAC/SecurityLabels';
import { useSecurityLabelChoices } from '../../../../lib/chats/securityLabelChoices';

const workspaceDefaultLabel = (options: SecurityLabelOptions | undefined, mode: string): ISecurityLabel | undefined => {
	const classifications = options?.classifications ?? [];
	if (!options || !classifications.length || (mode !== 'lowest' && mode !== 'highest')) {
		return undefined;
	}
	const picked = mode === 'lowest' ? classifications[0] : classifications[classifications.length - 1];
	return { policyId: options.policyId, classification: picked.lacv, categories: [] };
};

export type ComposerSecurityLabel = {
	/** Whether messages in this room carry labels */
	offered: boolean;
	/** The label the next message gets: the sender's pick, else the room's or the workspace's default */
	label?: ISecurityLabel;
	/** The label the next message gets without a pick */
	defaultLabel?: ISecurityLabel;
	/** Whether the label is the sender's pick */
	chosen: boolean;
	/** Whether the next message cannot be sent until a label is picked */
	missing: boolean;
	options?: SecurityLabelOptions;
	/** Why the label cannot be picked: it follows the quoted messages, or is the one of the message being edited */
	locked?: 'quote' | 'edit';
	/** Whether the quoted messages have no label in common, so the message cannot be sent */
	quoteConflict?: boolean;
};

type ComposerContext = {
	/** The messages the next message quotes */
	quotedMessages?: Pick<IMessage, 'securityLabel'>[];
	/** The message being edited, when the composer edits one */
	editing?: Pick<IMessage, 'securityLabel'>;
};

/**
 * The security label the composer of a room shows, and whether sending must wait for one.
 */
export const useComposerSecurityLabel = (
	room: Pick<IRoom, '_id' | 'securityLabels' | 'xmppFederation'>,
	{ quotedMessages = [], editing }: ComposerContext = {},
): ComposerSecurityLabel => {
	const offered = useSetting('ABAC_Security_Labels_Enabled', false) && roomTakesSecurityLabels(room);
	const required = useSetting('ABAC_Security_Labels_Required', true);
	const workspaceDefault = useSetting('ABAC_Security_Labels_Default_Room_Label', 'none');
	const chosenLabel = useSecurityLabelChoices((choices) => choices[room._id]);
	const { data: options } = useSecurityLabelOptions(room._id, 'sender', offered);

	if (!offered) {
		return { offered, chosen: false, missing: false };
	}

	const defaultLabel = room.securityLabels?.defaultLabel ?? workspaceDefaultLabel(options, workspaceDefault);

	if (editing) {
		return { offered, label: editing.securityLabel, defaultLabel, chosen: false, missing: false, options, locked: 'edit' };
	}

	const quotedLabels = quotedMessages.map(({ securityLabel }) => securityLabel).filter(isTruthy);
	if (quotedLabels.length) {
		const covering = combineQuotedLabels(quotedLabels, options);
		return {
			offered,
			label: covering,
			defaultLabel,
			chosen: false,
			missing: !covering,
			options,
			locked: 'quote',
			quoteConflict: !covering,
		};
	}

	const label = chosenLabel ?? defaultLabel;

	return { offered, label, defaultLabel, chosen: Boolean(chosenLabel), missing: required && !label, options };
};
