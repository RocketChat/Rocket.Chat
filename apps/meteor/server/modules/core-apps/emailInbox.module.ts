import type { IUiKitCoreApp, UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';
import { Messages, Rooms } from '@rocket.chat/models';
import type * as UiKit from '@rocket.chat/ui-kit';

import { sendEmailAttachment } from '../../features/EmailInbox/sendEmailAttachment';
import { EMAIL_INBOX_APP_ID, SEND_ATTACHMENT_ACTION_ID } from '../../features/EmailInbox/uiKit';
import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { i18n } from '../../lib/i18n';
import { notifyOnMessageChange } from '../../lib/notifyListener';
import { settings } from '../../settings';

/** Emails the files of a message of an email room when its offer is clicked, once per offer. */
export class EmailInboxModule implements IUiKitCoreApp {
	appId = EMAIL_INBOX_APP_ID;

	async blockAction({ actionId, message: mid, user, room }: UiKitCoreAppBlockActionPayload): Promise<UiKit.ServerInteraction | undefined> {
		if (!user || actionId !== SEND_ATTACHMENT_ACTION_ID || typeof mid !== 'string' || typeof room !== 'string') {
			return undefined;
		}

		const offer = await Messages.findOneById(mid, { projection: { rid: 1, blocks: 1 } });

		if (offer?.rid !== room || !(await canAccessRoomIdAsync(room, user._id))) {
			return undefined;
		}

		const button = offer.blocks
			?.flatMap((block) => (block.type === 'actions' ? block.elements : []))
			.find((element) => element.type === 'button' && element.appId === this.appId && element.actionId === actionId);
		const fileMessageId = button?.type === 'button' ? button.value : undefined;

		if (typeof fileMessageId !== 'string') {
			return undefined;
		}

		const [file, emailRoom] = await Promise.all([
			Messages.findOneById(fileMessageId, { projection: { rid: 1, u: 1 } }),
			Rooms.findOneById(room, { projection: { servedBy: 1, open: 1 } }),
		]);

		if (!emailRoom?.open || file?.rid !== room || (file.u._id !== user._id && emailRoom.servedBy?._id !== user._id)) {
			return undefined;
		}

		// Taking the button first is what keeps a second click, from here or another connection, from sending twice.
		const taken = await Messages.setBlocksByIdWhenActionPresent(mid, { appId: this.appId, actionId }, [
			{
				type: 'context',
				elements: [{ type: 'mrkdwn', text: i18n.t('Sent_via_email', { lng: settings.get<string>('Language') || 'en' }) }],
			},
		]);

		if (!taken) {
			return undefined;
		}

		void notifyOnMessageChange({ id: mid });

		// Whatever stops the email leaves the offer as it was, so it can be tried again.
		let sent = false;

		try {
			sent = await sendEmailAttachment(fileMessageId, { rid: room, userId: user._id });
		} finally {
			if (!sent && offer.blocks) {
				await Messages.setBlocksById(mid, offer.blocks);
				void notifyOnMessageChange({ id: mid });
			}
		}

		return undefined;
	}
}
