import { VisuallyHidden } from '@react-aria/visually-hidden';
import { getUserDisplayName } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import CallMessagePreviewList from './CallMessagePreviewList.js';
import CallMessagePreviewTimed from './CallMessagePreviewTimed.js';
import { useConferenceRoom, useConferenceViewer } from '../../context/ConferenceContext.js';
import type { ConferenceNewMessage } from '../../context/definitions.js';
import { useHeld } from '../../hooks/useHeld.js';
import { useNodesByKey } from '../../hooks/useNodesByKey.js';
import { MESSAGE_PREVIEWS_ANNOUNCED, MESSAGE_PREVIEWS_SHOWN, MESSAGE_PREVIEWS_SHOWN_COMPACT } from '../../lib/constants.js';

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
	const [held, holdHandlers] = useHeld<HTMLElement>();

	const [items, itemRef] = useNodesByKey<HTMLElement>();
	const [openButtons, openButtonRef] = useNodesByKey<HTMLElement>();

	const hasFocus = (mid: string) => {
		const item = items.get(mid);
		// The item's own document: the window can run in a popout, whose focus is not the opener's.
		return !!item?.contains(item.ownerDocument.activeElement);
	};

	/** Moves the focus to the preview's open button, or out of the previews when there is none. */
	const focusPreview = (mid: string | undefined) => {
		const target = mid && openButtons.get(mid);
		if (target) {
			target.focus();
		} else {
			onFocusLeave();
		}
	};

	// Let go, the previews catch up: the newest messages, as many as fit the window. Before paint, and before a
	// preview that leaves takes the focus with it.
	const catchUp = useStableCallback(() => {
		if (held || (waiting.length === 0 && shown.length <= limit)) {
			return;
		}

		const next = [...shown, ...waiting].slice(-limit);
		const leaving = shown.filter((message) => !next.includes(message));
		if (leaving.some(({ _id }) => hasFocus(_id))) {
			focusPreview(next.find(({ _id }) => openButtons.has(_id))?._id);
		}

		setShown(next);
		setWaiting([]);
	});

	useLayoutEffect(() => catchUp(), [held, waiting, shown, limit, catchUp]);

	const handleNewMessage = useStableCallback((message: ConferenceNewMessage) => {
		setAnnounced((announced) => [...announced, message].slice(-MESSAGE_PREVIEWS_ANNOUNCED));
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

	const handOffFocus = (mid: string) => {
		if (!hasFocus(mid)) {
			return;
		}

		const index = previews.findIndex(({ _id }) => _id === mid);
		focusPreview((previews[index + 1] ?? previews[index - 1])?._id);
	};

	const remove = (mid: string) => {
		handOffFocus(mid);
		setShown((shown) => shown.filter(({ _id }) => _id !== mid));
	};

	return (
		<>
			{/* Apart from the list: a live region wrapping the buttons reads them out with every message. */}
			<VisuallyHidden role='log'>
				{announced.map(toPreview).map(({ _id, name, text }) => (
					<p key={_id}>{t('Chat_message_from_name', { name, message: text })}</p>
				))}
			</VisuallyHidden>
			<CallMessagePreviewList aria-label={t('New_messages')} {...holdHandlers}>
				{previews.map(({ _id, username, name, text }) => (
					<CallMessagePreviewTimed
						key={_id}
						compact={compact}
						held={held}
						ref={itemRef(_id)}
						openButtonRef={openButtonRef(_id)}
						username={username}
						name={name}
						text={text}
						onOpen={() => onOpen(_id)}
						onDismiss={() => remove(_id)}
						onExpire={() => remove(_id)}
					/>
				))}
			</CallMessagePreviewList>
		</>
	);
};

export default CallMessagePreviews;
