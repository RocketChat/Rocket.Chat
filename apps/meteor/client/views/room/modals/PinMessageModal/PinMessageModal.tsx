import type { MessageQuoteAttachment, IMessage } from '@rocket.chat/core-typings';
import { Stack, Text } from '@rocket.chat/fuselage';
import { useUserDisplayName, GenericModal } from '@rocket.chat/ui-client';
import { useUserAvatarPath } from '@rocket.chat/ui-contexts';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { QuoteAttachment } from '../../../../components/message/content/attachments/QuoteAttachment';
import ModalBody from '../../../../components/ModalBody';
import ModalParagraph from '../../../../components/ModalParagraph';
import AttachmentProvider from '../../../../providers/AttachmentProvider';

export type PinMessageModalProps = { message: IMessage } & ComponentProps<typeof GenericModal>;

const PinMessageModal = ({ message, ...props }: PinMessageModalProps) => {
	const { t } = useTranslation();
	const getUserAvatarPath = useUserAvatarPath();
	const displayName = useUserDisplayName(message.u);
	const avatarUrl = getUserAvatarPath(message.u.username);

	const attachment = {
		author_name: String(displayName),
		author_link: '',
		author_icon: avatarUrl,
		message_link: '',
		text: message.msg,
		attachments: message.attachments as MessageQuoteAttachment[],
		md: message.md,
	};

	return (
		<GenericModal icon='pin' title={t('Pin_Message')} variant='warning' confirmText={t('Yes_pin_message')} {...props}>
			<ModalBody>
				<ModalParagraph>{t('Are_you_sure_you_want_to_pin_this_message')}</ModalParagraph>
				<AttachmentProvider>
					<QuoteAttachment attachment={attachment} />
				</AttachmentProvider>
				<Stack>
					<Text is='p' fontScale='c1'>
						{t('Pinned_messages_are_visible_to_everyone')}
					</Text>
					<Text is='p' fontScale='c1'>
						{t('Starred_messages_are_only_visible_to_you')}
					</Text>
				</Stack>
			</ModalBody>
		</GenericModal>
	);
};

export default PinMessageModal;
