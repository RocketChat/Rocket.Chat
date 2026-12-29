/* oxlint-disable complexity */
import { isRoomFederated, isRoomNativeFederated } from '@rocket.chat/core-typings';
import { useContentBoxSize, useMediaQuery, useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { Options } from '@rocket.chat/message-parser';
import { useFormatDateAndTime, useMergedRefsV2 } from '@rocket.chat/ui-client';
import { MessageComposerHint, RichTextComposerInputExpandable } from '@rocket.chat/ui-composer';
import { useUserPreference, useLayout, useSetting, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import type { ReactElement, FormEvent, MouseEvent, ClipboardEvent } from 'react';
import { memo, useRef, useReducer, useCallback, useState, useSyncExternalStore, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useExternalLink } from '../../../../hooks/useExternalLink';
import { useIsFederationEnabled } from '../../../../hooks/useIsFederationEnabled';
import { createRichTextComposerAPI } from '../../../../lib/createRichTextComposerAPI';
import { emoji } from '../../../../lib/emoji';
import { formattingButtons } from '../../../../lib/messageBoxFormatting';
import { roomCoordinator } from '../../../../lib/rooms/roomCoordinator';
import { getContentEndOffset, getSelectionRange, setSelectionRange } from '../../../../lib/selectionRange';
import { keyCodes } from '../../../../lib/utils/keyCodes';
import { Subscriptions } from '../../../../stores';
import { useFileUpload } from '../../body/hooks/useFileUpload';
import { useChat } from '../../contexts/ChatContext';
import { useComposerPopupOptions } from '../../contexts/ComposerPopupContext';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import { useAutoLinkDomains } from '../../MessageList/hooks/useAutoLinkDomains';
import { getComposerPopupListboxId, useComposerBoxPopup } from '../hooks/useComposerBoxPopup';
import { useEnablePopupPreview } from '../hooks/useEnablePopupPreview';
import { useApplyLateDraft } from './hooks/useApplyLateDraft';
import { useComposerHistory } from './hooks/useComposerHistory';
import { useDraft } from './hooks/useDraft';
import { useMessageBoxAutoFocus } from './hooks/useMessageBoxAutoFocus';
import { useMessageBoxPlaceholder } from './hooks/useMessageBoxPlaceholder';
import type { MessageBoxProps } from './MessageBox';
import MessageBoxBase from './MessageBoxBase';
import {
	emptySubscribe,
	getEmptyFalse,
	getEmptyArray,
	handleFormattingShortcut,
	extractImageFilesFromClipboard,
	extractPastedPlainText,
	getClickedLink,
	getModifierClickHref,
	isCmdOrCtrlPressed,
} from './messageBoxHelpers';
import MessageComposerFiles from './MessageComposerFiles';
import { useScheduledMessageEditing } from './ScheduleMessage/useScheduledMessageEditing';
import { handleRichTextSelectionWrapping } from './wrapSelection';

// The first boolean will be used to enable/disable the send button
// The second boolean will be used to show/hide the placeholder
type TypingState = {
	isTyping: boolean;
	hideplaceholder: boolean;
};

const cursorMap = new WeakMap<
	HTMLElement,
	{
		selectionStart: number;
		selectionEnd: number;
	}
>();

const reducer = (_: unknown, text: string): TypingState => ({
	isTyping: Boolean(text.trim()),
	hideplaceholder: Boolean(text),
});

const RichTextMessageBox = ({
	tmid,
	onSend,
	onJoin,
	onNavigateToNextMessage,
	onNavigateToPreviousMessage,
	onEscape,
	onTyping,
	tshow,
	previewUrls,
	threadExists,
}: MessageBoxProps): ReactElement => {
	'use no memo';

	const chat = useChat();
	const room = useRoom();
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const e2eEnabled = useSetting('E2E_Enable', false);
	const unencryptedMessagesAllowed = useSetting('E2E_Allow_Unencrypted_Messages', false);
	const isSlashCommandAllowed = !e2eEnabled || !room.encrypted || unencryptedMessagesAllowed;
	const composerPlaceholder = useMessageBoxPlaceholder(t('Message'), room);
	const quoteChainLimit = useSetting('Message_QuoteChainLimit', 2);

	const [stateTyping, setTyping] = useReducer(reducer, { isTyping: false, hideplaceholder: false });
	const { isTyping: typing, hideplaceholder } = stateTyping;

	const { isMobile } = useLayout();
	const sendOnEnterBehavior = useUserPreference<'normal' | 'alternative' | 'desktop'>('sendOnEnter') || isMobile;
	const sendOnEnter = sendOnEnterBehavior == null || sendOnEnterBehavior === 'normal' || (sendOnEnterBehavior === 'desktop' && !isMobile);

	if (!chat) {
		throw new Error('Chat context not found');
	}

	const handleInput = useStableCallback((event: FormEvent<HTMLElement>) => {
		const target = event.target as HTMLDivElement;

		// Touching the DOM mid-composition aborts it, so only the derived React state is updated while
		// an IME composition (dead keys, CJK input, predictive text) is still in flight.
		if ((event.nativeEvent as InputEvent).isComposing) {
			setTyping(chat.composer?.text ?? target.innerText.replace(/\n$/, ''));
			return;
		}

		const { childNodes } = target;

		// Normalize <div><br></div> to just <br>
		if (childNodes.length === 1 && childNodes[0].nodeName === 'DIV' && (childNodes[0] as HTMLElement).innerHTML === '<br>') {
			target.innerHTML = '<br>';
		}

		// Normalize empty DOM to <br>
		if (target.innerHTML === '') {
			target.innerHTML = '<br>';
		}

		setTyping(chat.composer?.text ?? target.innerText.replace(/\n$/, ''));
	});

	const setLastCursorPosition = (e: React.FocusEvent<HTMLElement>) => {
		const node = e.currentTarget as HTMLDivElement;
		cursorMap.set(node, getSelectionRange(node));
	};

	const getLastCursorPosition = (e: React.FocusEvent<HTMLElement>) => {
		const node = e.currentTarget as HTMLDivElement;
		const savedPosition = cursorMap.get(node);
		if (savedPosition === undefined) {
			return;
		}

		setSelectionRange(node, savedPosition.selectionStart, savedPosition.selectionEnd);
	};

	const contentEditableRef = useRef<HTMLDivElement>(null);

	const messageComposerRef = useRef<HTMLElement>(null);

	const subscription = useRoomSubscription();
	const { initialValue, lateDraft, persistLocal, flushDraft, discardDraft } = useDraft(
		room._id,
		tmid ? subscription?.threadDrafts?.[tmid] : subscription?.draft,
		tmid,
		threadExists,
		subscription?.hadDraft === true,
	);
	useApplyLateDraft(chat, initialValue, lateDraft);

	// Get parse options and pass it as prop to the RichTextComposer API
	// Colors and KaTeX are intentionally left out: gazzodown-alt has no renderer for those nodes,
	// so enabling them would make the typed text disappear.
	// Emoticons are left out as well: the composer keeps them as the typed text.
	const customDomains = useAutoLinkDomains();

	const parseOptions = useMemo<Options>(
		() => ({
			emoticons: false,
			customDomains,
		}),
		[customDomains],
	);

	const callbackRef = useCallback(
		(node: HTMLDivElement) => {
			if (!chat.composer) {
				chat.setComposerAPI(
					createRichTextComposerAPI(node, persistLocal, discardDraft, initialValue, quoteChainLimit, parseOptions, messageComposerRef, {
						rid: room._id,
						tmid,
					}),
				);
			}

			return () => {
				if (!chat.composer) {
					return;
				}

				flushDraft();
				chat.setComposerAPI();
			};
		},
		[chat, discardDraft, flushDraft, initialValue, persistLocal, quoteChainLimit, parseOptions, room._id, tmid],
	);

	const isTouchDevice = useMediaQuery('(pointer: coarse)');
	const autofocusRef = useMessageBoxAutoFocus(!isTouchDevice);

	const useEmojis = useUserPreference<boolean>('useEmojis');

	const handleOpenEmojiPicker = useStableCallback((e: MouseEvent<HTMLElement>) => {
		e.stopPropagation();
		e.preventDefault();

		if (!useEmojis) {
			return;
		}

		const ref = messageComposerRef.current as HTMLElement;
		chat.emojiPicker.open(ref, (emojiName: string) => {
			const emojiEntry = emoji.list[`:${emojiName}:`];
			const text = emojiEntry && 'unicode' in emojiEntry && emojiEntry.unicode ? ` ${emojiEntry.unicode} ` : ` :${emojiName}: `;
			chat.composer?.insertText(text);
		});
	});

	const { hasUploads, handleUploadFiles, isUploading, isProcessingUploads } = useFileUpload();

	const popupOptions = useComposerPopupOptions();
	const popup = useComposerBoxPopup(popupOptions);

	const scheduledEdit = useScheduledMessageEditing(room._id, tmid, chat.composer, (value) =>
		onSend?.({ value, tshow, previewUrls, isSlashCommandAllowed }),
	);

	const handleSendMessage = useStableCallback(() => {
		if (isUploading || isProcessingUploads) {
			return;
		}

		const text = chat.composer?.text ?? '';
		popup.clear();

		if (scheduledEdit.handleSend(text)) {
			return;
		}

		void onSend?.({
			value: text,
			tshow,
			previewUrls,
			isSlashCommandAllowed,
		});
	});

	const closeEditing = async (event: KeyboardEvent | MouseEvent<HTMLElement>) => {
		if (scheduledEdit.handleClose(event)) {
			return;
		}
		const input = contentEditableRef.current as HTMLDivElement;
		const mid = chat.currentEditingMessage.getMID();

		if (!mid) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();

		// NOTE: if the message was reset (i.e. content changed), we keep the editing mode on
		const reset = await chat.currentEditingMessage.reset();

		if (!reset) {
			await chat.currentEditingMessage.cancel();
			await chat.currentEditingMessage.stop();
		}

		popup.clear();

		// Sets the cursor position to the end after resetting an edited message
		const end = getContentEndOffset(input);
		setSelectionRange(input, end, end);
		input.focus();
	};

	const isEditing = useSyncExternalStore(chat.composer?.editing.subscribe ?? emptySubscribe, chat.composer?.editing.get ?? getEmptyFalse);

	const isRecordingAudio = useSyncExternalStore(
		chat.composer?.recording.subscribe ?? emptySubscribe,
		chat.composer?.recording.get ?? getEmptyFalse,
	);

	const isMicrophoneDenied = useSyncExternalStore(
		chat.composer?.isMicrophoneDenied.subscribe ?? emptySubscribe,
		chat.composer?.isMicrophoneDenied.get ?? getEmptyFalse,
	);

	const isRecordingVideo = useSyncExternalStore(
		chat.composer?.recordingVideo.subscribe ?? emptySubscribe,
		chat.composer?.recordingVideo.get ?? getEmptyFalse,
	);

	const formatters = useSyncExternalStore(
		chat.composer?.formatters.subscribe ?? emptySubscribe,
		chat.composer?.formatters.get ?? getEmptyArray,
	);

	const isRecording = isRecordingAudio || isRecordingVideo;

	const federationMatrixEnabled = useIsFederationEnabled();
	const subscribeSubscriptions = useCallback((onStoreChange: () => void) => Subscriptions.useStore.subscribe(onStoreChange), []);
	const canSend = useSyncExternalStore(subscribeSubscriptions, () => {
		if (!room.t) {
			return false;
		}

		if (!roomCoordinator.getRoomDirectives(room.t).canSendMessage(room)) {
			return false;
		}

		if (isRoomFederated(room)) {
			if (!isRoomNativeFederated(room)) {
				return false;
			}
			return federationMatrixEnabled;
		}
		return true;
	});

	// A contenteditable ignores `disabled`, so the handlers have to bail out themselves: the browser
	// keeps firing keydown on an already-focused node after it stops being editable.
	const disabled = isRecording || !canSend || isProcessingUploads;

	const keyboardEventHandler = useStableCallback((event: KeyboardEvent) => {
		if (disabled) {
			return;
		}

		// While an IME composition is open the keys belong to it: Enter confirms the candidate and the
		// arrows move through it, so acting on them here would send the message or leave the room instead.
		// keyCode 229 is the placeholder some browsers report for keys consumed by the IME, which is every
		// key of a composition on Windows, so the typing indicator still has to be notified here.
		if (event.isComposing || event.keyCode === 229) {
			onTyping?.();
			return;
		}

		const { which: keyCode } = event;

		const input = event.target as HTMLDivElement;

		const isSubmitKey = keyCode === keyCodes.CARRIAGE_RETURN || keyCode === keyCodes.NEW_LINE;

		if (isSubmitKey) {
			const withModifier = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;
			const isSending = (sendOnEnter && !withModifier) || (!sendOnEnter && withModifier);

			event.preventDefault();
			if (!isSending) {
				chat.composer?.insertNewLine();
				return false;
			}
			handleSendMessage();
			return false;
		}

		if (chat.composer && handleFormattingShortcut(event, [...formattingButtons], chat.composer, true)) {
			return;
		}

		if (event.shiftKey || event.ctrlKey || event.metaKey) {
			return;
		}

		switch (event.key) {
			case 'Escape': {
				if (scheduledEdit.handleClose(event)) {
					event.stopPropagation();
					return;
				}
				closeEditing(event);
				if (!chat.composer?.text.trim()) onEscape?.();
				return;
			}

			case 'ArrowUp': {
				const { selectionEnd } = getSelectionRange(input);

				if (selectionEnd === 0 && !scheduledEdit.editing) {
					event.preventDefault();
					event.stopPropagation();

					onNavigateToPreviousMessage?.();

					if (event.altKey) {
						setSelectionRange(input, 0, 0);
					}
				}

				return;
			}

			case 'ArrowDown': {
				const { selectionEnd } = getSelectionRange(input);

				const textLength = chat.composer?.text.length ?? 0;

				if (selectionEnd === textLength) {
					event.preventDefault();
					event.stopPropagation();

					onNavigateToNextMessage?.();

					if (event.altKey) {
						setSelectionRange(input, textLength, textLength);
					}
				}
			}
		}

		onTyping?.();
	});

	const newSizes = useContentBoxSize(contentEditableRef);

	const format = useFormatDateAndTime();

	const joinMutation = useMutation({
		mutationFn: async () => onJoin?.(),
	});

	const handlePaste = useStableCallback((event: ClipboardEvent<HTMLDivElement>) => {
		if (disabled) {
			event.preventDefault();
			return;
		}

		const files = extractImageFilesFromClipboard(event, format);

		if (files.length) {
			event.preventDefault();

			if (isEditing) {
				dispatchToastMessage({ type: 'error', message: t('Files_cannot_be_attached_while_editing') });
			} else {
				handleUploadFiles?.(files);
			}
			return;
		}

		const pastedText = extractPastedPlainText(event);

		if (pastedText !== undefined) {
			event.preventDefault();
			chat.composer?.insertText(pastedText);
		}
	});

	const openExternalLink = useExternalLink();

	const handleClick = useStableCallback((event: MouseEvent<HTMLDivElement>) => {
		if (!getClickedLink(event)) {
			return;
		}

		// Claim the event before the router's document listener turns a composer link into a navigation.
		event.preventDefault();

		const href = getModifierClickHref(event);

		if (href) {
			openExternalLink(href);
		}
	});

	const [linkModifier, setLinkModifier] = useState(false);

	const handleMouseMove = useStableCallback((event: MouseEvent<HTMLDivElement>) => setLinkModifier(isCmdOrCtrlPressed(event)));

	const handleMouseLeave = useStableCallback(() => setLinkModifier(false));

	const keyDownHandlerCallbackRef = useCallback(
		(node: HTMLDivElement) => {
			const eventHandler = (e: KeyboardEvent) => keyboardEventHandler(e);
			node.addEventListener('keydown', eventHandler);

			return () => {
				node.removeEventListener('keydown', eventHandler);
			};
		},
		[keyboardEventHandler],
	);

	const beforeInputHandlerCallbackRef = useCallback(
		(node: HTMLDivElement) => {
			const eventHandler = (e: Event) => handleRichTextSelectionWrapping(e as InputEvent, chat);
			node.addEventListener('beforeinput', eventHandler);

			return () => {
				node.removeEventListener('beforeinput', eventHandler);
			};
		},
		[chat],
	);
	const composerHistoryRef = useComposerHistory(parseOptions);

	const newMergedRefs = useMergedRefsV2(
		popup.callbackRef,
		contentEditableRef,
		callbackRef,
		autofocusRef,
		keyDownHandlerCallbackRef,
		beforeInputHandlerCallbackRef,
		composerHistoryRef,
	);

	const shouldPopupPreview = useEnablePopupPreview(popup.filter, popup.option);

	return (
		<MessageBoxBase
			rid={room._id}
			tmid={tmid}
			tshow={tshow}
			composer={chat.composer}
			messageComposerRef={messageComposerRef}
			popup={popup}
			shouldPopupPreview={shouldPopupPreview}
			isEditing={isEditing}
			isEditingScheduled={!!scheduledEdit.editing}
			isRecording={isRecording}
			isRecordingAudio={isRecordingAudio}
			isRecordingVideo={isRecordingVideo}
			isMicrophoneDenied={isMicrophoneDenied}
			formatters={formatters}
			canSend={canSend}
			useEmojis={useEmojis}
			sendEnabled={canSend && !isUploading && !isProcessingUploads && (typing || isEditing || hasUploads)}
			sendActive={typing || isEditing || hasUploads}
			inlineSize={newSizes.inlineSize}
			e2eEnabled={e2eEnabled}
			unencryptedMessagesAllowed={unencryptedMessagesAllowed}
			isMobile={isMobile}
			joinPending={joinMutation.isPending}
			onEmojiClick={handleOpenEmojiPicker}
			onSend={handleSendMessage}
			onJoin={onJoin}
			closeEditing={closeEditing}
			hint={
				<MessageComposerHint icon='flask' helperText=''>
					{t('Experiment_Realtime_message_composer')}
				</MessageComposerHint>
			}
			input={
				<RichTextComposerInputExpandable
					dimensions={newSizes}
					ref={newMergedRefs}
					aria-label={composerPlaceholder}
					name='msg'
					disabled={disabled}
					onInput={handleInput}
					placeholder={composerPlaceholder}
					hideplaceholder={hideplaceholder}
					hidetext={isRecordingAudio}
					onPaste={handlePaste}
					onClick={handleClick}
					onMouseMove={handleMouseMove}
					onMouseLeave={handleMouseLeave}
					linkmodifier={linkModifier}
					aria-activedescendant={popup.focused ? `popup-item-${popup.focused._id}` : undefined}
					aria-autocomplete='list'
					aria-controls={getComposerPopupListboxId(popup, shouldPopupPreview)}
					onBlur={setLastCursorPosition}
					onFocus={getLastCursorPosition}
				/>
			}
			files={<MessageComposerFiles />}
		/>
	);
};

export default memo(RichTextMessageBox);
