import type { IMessage, IRoom, MessageAttachmentAction } from '@rocket.chat/core-typings';
import { Box, Button, ButtonGroup } from '@rocket.chat/fuselage';

import { useExternalLink } from '../../../../../hooks/useExternalLink';
import UiKitAttachmentBlock from '../../../uikit/UiKitAttachmentBlock';
import { getActionAttachmentBlocks, isVisibleAction } from './actionAttachmentBlocks';
import ActionAttachmentButton from './ActionAttachmentButton';

export type ActionAttachmentProps = MessageAttachmentAction & {
	/** Where the attachment is in the stored message, when it is known: then the server handles its buttons. */
	location?: { rid: IRoom['_id']; mid: IMessage['_id']; attachmentIndex: number };
};

export const ActionAttachment = ({ actions, location }: ActionAttachmentProps) => {
	const handleLinkClick = useExternalLink();

	// A UiKit button has no image: an attachment with an image button keeps every button as it was.
	if (location && !actions.some((action) => isVisibleAction(action) && action.image_url)) {
		const blocks = getActionAttachmentBlocks(actions, location.attachmentIndex);

		return blocks.length ? <UiKitAttachmentBlock rid={location.rid} mid={location.mid} blocks={blocks} /> : null;
	}

	return (
		<Box marginBlock={4}>
			<ButtonGroup small>
				{actions
					.filter(isVisibleAction)
					.map(({ text, url, msgId, msg, msg_processing_type: processingType = 'sendMessage', image_url: image }, index) => {
						const content = image ? <Box is='img' src={image} maxHeight={200} /> : text;
						if (url) {
							return (
								<Button role='link' onClick={() => handleLinkClick(url)} key={index} size='small'>
									{content}
								</Button>
							);
						}
						return (
							<ActionAttachmentButton key={index} processingType={processingType} msg={msg} mid={msgId}>
								{content}
							</ActionAttachmentButton>
						);
					})}
			</ButtonGroup>
		</Box>
	);
};
