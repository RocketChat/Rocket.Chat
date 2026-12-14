import { VisuallyHidden } from '@react-aria/visually-hidden';
import { getUserDisplayName } from '@rocket.chat/core-typings';
import { Stack } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import CallMessageAnnouncement from './CallMessageAnnouncement.js';
import CallMessagePreview from './CallMessagePreview.js';
import { CallMessagePreviewListContext } from './CallMessagePreviewListContext.js';
import type { CallMessagePreviewEntry } from './CallMessagePreviewListContext.js';
import { useConferenceRoom, useConferenceViewer } from '../../context/ConferenceContext.js';
import type { ConferenceNewMessage } from '../../context/definitions.js';
import { useHeld } from '../../hooks/useHeld.js';
import { MESSAGE_PREVIEWS_SHOWN, MESSAGE_PREVIEWS_SHOWN_COMPACT } from '../../lib/constants.js';

export type CallMessagePreviewListProps = {
	compact?: boolean;
	onOpen: (mid: string) => void;
	/** Where the keyboard's focus goes when the last preview it was on leaves. */
	onFocusLeave: () => void;
};

/**
 * The call chat's new messages, previewed over the call, newest last, and announced as they arrive. While the previews
 * are held nothing leaves and nothing is replaced; newer messages, and a window that fits fewer, wait for them to be let go.
 */
const CallMessagePreviewList = ({ compact = false, onOpen, onFocusLeave }: CallMessagePreviewListProps) => {
	const { t } = useTranslation();
	const { onNewMessage } = useConferenceRoom();
	const { useRealName } = useConferenceViewer();
	const limit = compact ? MESSAGE_PREVIEWS_SHOWN_COMPACT : MESSAGE_PREVIEWS_SHOWN;

	const [shown, setShown] = useState<ConferenceNewMessage[]>([]);
	const [waiting, setWaiting] = useState<ConferenceNewMessage[]>([]);
	const [announced, setAnnounced] = useState<ConferenceNewMessage[]>([]);

	const [heldRef, held] = useHeld();

	const [entries] = useState(() => new Set<CallMessagePreviewEntry>());
	const leaveFocus = useStableCallback(onFocusLeave);

	const registerPreview = useCallback(
		(preview: CallMessagePreviewEntry) => {
			entries.add(preview);

			return () => {
				const previews = [...entries];
				const index = previews.indexOf(preview);
				entries.delete(preview);

				if (!preview.hasFocus()) {
					return;
				}

				const next = previews[index + 1] ?? previews[index - 1];
				if (!next?.focus()) {
					leaveFocus();
				}
			};
		},
		[entries, leaveFocus],
	);

	const context = useMemo(() => ({ registerPreview }), [registerPreview]);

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
				<CallMessagePreviewListContext.Provider value={context}>
					<Stack is='ul' gap='x8' ref={heldRef} aria-label={t('New_messages')}>
						{previews.map(({ _id, username, name, text }) => (
							<CallMessagePreview
								key={_id}
								compact={compact}
								held={held}
								username={username}
								name={name}
								text={text}
								onOpen={() => onOpen(_id)}
								onDismiss={() => remove(_id)}
								onExpire={() => remove(_id)}
							/>
						))}
					</Stack>
				</CallMessagePreviewListContext.Provider>
			)}
		</>
	);
};

export default CallMessagePreviewList;
