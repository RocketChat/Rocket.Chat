import { VisuallyHidden } from '@react-aria/visually-hidden';
import { getUserDisplayName } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import CallMessageAnnouncement from './CallMessageAnnouncement.js';
import CallMessagePreviewList from './CallMessagePreviewList.js';
import CallMessagePreviewTimed from './CallMessagePreviewTimed.js';
import { useConferenceRoom, useConferenceViewer } from '../../context/ConferenceContext.js';
import type { ConferenceNewMessage } from '../../context/definitions.js';
import { useHeld } from '../../hooks/useHeld.js';
import { MESSAGE_PREVIEWS_SHOWN, MESSAGE_PREVIEWS_SHOWN_COMPACT } from '../../lib/constants.js';

export type CallMessagePreviewsProps = {
	compact?: boolean;
	onOpen: (mid: string) => void;
	/** Where the keyboard's focus goes when the last preview it was on leaves. */
	onFocusLeave: () => void;
};

/**
 * The call chat's new messages, previewed over the call and announced as they arrive. While the previews are
 * held nothing leaves and nothing is replaced; newer messages, and a window that fits fewer, wait for them to be let go.
 */
const CallMessagePreviews = ({ compact = false, onOpen, onFocusLeave }: CallMessagePreviewsProps) => {
	const { t } = useTranslation();
	const { onNewMessage } = useConferenceRoom();
	const { useRealName } = useConferenceViewer();
	const limit = compact ? MESSAGE_PREVIEWS_SHOWN_COMPACT : MESSAGE_PREVIEWS_SHOWN;

	const [shown, setShown] = useState<ConferenceNewMessage[]>([]);
	const [waiting, setWaiting] = useState<ConferenceNewMessage[]>([]);
	const [announced, setAnnounced] = useState<ConferenceNewMessage[]>([]);

	const [heldRef, held] = useHeld();

	// Let go, the previews catch up before they are painted: the newest messages, as many as fit the window.
	const catchUp = useStableCallback(() => {
		if (held || (waiting.length === 0 && shown.length <= limit)) {
			return;
		}

		setShown([...shown, ...waiting].slice(-limit));
		setWaiting([]);
	});

	useLayoutEffect(() => catchUp(), [held, waiting, shown, limit, catchUp]);

	const handleNewMessage = useStableCallback((message: ConferenceNewMessage) => {
		setAnnounced((announced) => [...announced, message]);
		if (held) {
			setWaiting((waiting) => [...waiting, message]);
		} else {
			setShown((shown) => [...shown, message]);
		}
	});

	useEffect(() => onNewMessage(handleNewMessage), [onNewMessage, handleNewMessage]);

	const toPreview = ({ _id, username, name, text }: ConferenceNewMessage) => ({
		_id,
		username,
		name: getUserDisplayName(name, username, useRealName) ?? username,
		text: text ?? t('Encrypted_message_preview_unavailable'),
	});

	const previews = shown.map(toPreview);

	const remove = (mid: string) => setShown((shown) => shown.filter(({ _id }) => _id !== mid));

	return (
		<>
			{/* Apart from the list: a live region wrapping the buttons reads them out with every message. */}
			<VisuallyHidden role='log' aria-label={t('New_messages')}>
				{announced.map(toPreview).map(({ _id, name, text }) => (
					<CallMessageAnnouncement
						key={_id}
						onExpire={() => setAnnounced((announced) => announced.filter((message) => message._id !== _id))}
					>
						{t('Chat_message_from_name', { name, message: text })}
					</CallMessageAnnouncement>
				))}
			</VisuallyHidden>
			{previews.length > 0 && (
				<CallMessagePreviewList ref={heldRef} aria-label={t('New_messages')} onFocusLeave={onFocusLeave}>
					{previews.map(({ _id, username, name, text }) => (
						<CallMessagePreviewTimed
							key={_id}
							compact={compact}
							held={held}
							username={username}
							name={name}
							text={text}
							onOpen={() => onOpen(_id)}
							onDismiss={() => remove(_id)}
							onExpire={() => remove(_id)}
							onFocusLeave={onFocusLeave}
						/>
					))}
				</CallMessagePreviewList>
			)}
		</>
	);
};

export default CallMessagePreviews;
