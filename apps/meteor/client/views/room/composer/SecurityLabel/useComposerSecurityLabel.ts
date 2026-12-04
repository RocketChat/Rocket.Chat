import type { IRoom, ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';
import { useSetting } from '@rocket.chat/ui-contexts';

import { useSecurityLabelOptions } from '../../../../components/ABAC/SecurityLabels';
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
};

/**
 * The security label the composer of a room shows, and whether sending must wait for one.
 */
export const useComposerSecurityLabel = (room: Pick<IRoom, '_id' | 'securityLabels'>): ComposerSecurityLabel => {
	const offered = useSetting('ABAC_Security_Labels_Enabled', false) && Boolean(room.securityLabels?.enabled);
	const required = useSetting('ABAC_Security_Labels_Required', true);
	const workspaceDefault = useSetting('ABAC_Security_Labels_Default_Room_Label', 'none');
	const chosenLabel = useSecurityLabelChoices((choices) => choices[room._id]);
	const { data: options } = useSecurityLabelOptions(room._id, 'sender', offered);

	if (!offered) {
		return { offered, chosen: false, missing: false };
	}

	const defaultLabel = room.securityLabels?.defaultLabel ?? workspaceDefaultLabel(options, workspaceDefault);
	const label = chosenLabel ?? defaultLabel;

	return { offered, label, defaultLabel, chosen: Boolean(chosenLabel), missing: required && !label, options };
};
