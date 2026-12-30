import type { ActiveReaction } from '@rocket.chat/ui-conference/window';
import { playHandRaiseChime } from '@rocket.chat/ui-conference/window';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import type { LocalParticipant, Participant, RemoteParticipant, Room } from 'livekit-client';
import { RoomEvent } from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CallConnection, CallSFU } from './callConnections.js';
import type { HandsMap } from './callDataProtocol.js';
import {
	applyHand,
	createReaction,
	dropHand,
	encodeMessage as encode,
	isHandNews,
	orderRaisedHands,
	parseMessage,
	reactionIdFor,
	sweepReactions,
} from './callDataProtocol.js';
import type { CallPerson } from './callParticipants.js';
import type { FederatedSignals } from './useFederatedSignals.js';

const NO_HANDS: HandsMap = {};

const ownersOn = (owners: WeakMap<Room, Map<string, string>>, room: Room): Map<string, string> => {
	const known = owners.get(room) ?? new Map<string, string>();
	owners.set(room, known);
	return known;
};

export type CallDataChannelPeers = {
	/** Names the reader's own hand and reactions. */
	selfId: string;
	/** Every connection the call listens on. Messages are only ever sent on the reader's own. */
	connections: readonly CallConnection[];
	/** Who a participant on an SFU is; undefined for whoever is not a person in the call, whose messages are ignored. */
	personOf: (sfu: CallSFU, participant: Pick<Participant, 'identity' | 'name'>) => CallPerson | undefined;
	/** The identity a person goes by on their own SFU, which is what a mute request has to name. */
	targetOf: (personId: string) => string | undefined;
	/**
	 * In a federated call, where hands and reactions cross homeservers: those of other servers' members come from
	 * here instead of their SFUs, and the reader's go out through here as well as over the call.
	 */
	federation?: FederatedSignals;
};

/**
 * Raised hands, reactions and mute requests, carried over the data channel of every connection the call holds.
 *
 * The data channel does not replay, so a late joiner only learns of hands raised before they arrived because each
 * raiser rebroadcasts theirs when someone connects.
 *
 * In a federated call, other servers' members raise hands and react in the room, which every Matrix client reads,
 * so theirs are taken from there alone: their data channel would only repeat them.
 */
export const useCallDataChannel = (
	localParticipant: LocalParticipant,
	{ selfId, connections, personOf, targetOf, federation }: CallDataChannelPeers,
) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();

	const [handsMap, setHandsMap] = useState<HandsMap>({});
	const [localHandRaised, setLocalHandRaised] = useState(false);
	const localRaisedAtRef = useRef(0);
	/** Whose raised hand has already been announced, so the same hand is never announced twice. */
	const announcedHandsRef = useRef<Set<string>>(new Set());
	/**
	 * Per connection, who each participant with a hand up is: someone the roster already lets go of still has to leave
	 * the queue when they disconnect.
	 */
	const handOwnersRef = useRef(new WeakMap<Room, Map<string, string>>());

	const [activeReactions, setActiveReactions] = useState<ActiveReaction[]>([]);

	useEffect(() => {
		const listen = ({ sfu, room }: CallConnection) => {
			const onData = (payload: Uint8Array, participant?: RemoteParticipant) => {
				const msg = parseMessage(payload);
				if (!msg) return;
				if (federation && !sfu.local && msg.type !== 'mute') return;
				const sender = participant && personOf(sfu, participant);
				if (participant && !sender) return;
				if (msg.type === 'hand') {
					if (!sender || !participant) return;

					if (msg.raised) {
						ownersOn(handOwnersRef.current, room).set(participant.identity, sender.id);
					} else {
						ownersOn(handOwnersRef.current, room).delete(participant.identity);
					}

					// Announced only on the way up, and only for a hand that was not already up: a hand held through a
					// reconnect, or rebroadcast because we arrived after it went up, is not news. Kept in a ref rather than
					// read from state, because deciding inside a state updater means deciding again whenever React re-runs it.
					if (isHandNews(msg, announcedHandsRef.current.has(sender.id))) {
						announcedHandsRef.current.add(sender.id);
						playHandRaiseChime();
					}
					if (!msg.raised) {
						announcedHandsRef.current.delete(sender.id);
					}

					const now = Date.now();
					setHandsMap((prev) => applyHand(prev, sender.id, msg, now));
					return;
				}
				if (msg.type === 'mute') {
					// Muting is done here, by the microphone's own client: the only place a microphone can be turned off.
					// Only someone in the call may ask, never a packet nobody in it sent.
					if (!sender || msg.target !== localParticipant.identity) {
						return;
					}

					void localParticipant.setMicrophoneEnabled(false).catch((err: unknown) => {
						console.warn('mute request failed', err);
					});

					// A microphone that goes quiet on its own reads as a bug, so whose decision it was is said.
					dispatchToastMessage({
						type: 'info',
						message: t('You_were_muted_by__name__', { name: sender.displayName || t('User') }),
					});
					return;
				}
				if (msg.type !== 'reaction') return;
				const reaction = createReaction(sender?.id ?? selfId, msg.emoji, Date.now(), msg.reactionId);
				setActiveReactions((prev) => [...prev, reaction]);
			};
			room.on(RoomEvent.DataReceived, onData);
			return () => {
				room.off(RoomEvent.DataReceived, onData);
			};
		};

		const stops = connections.map(listen);
		return () => stops.forEach((stop) => stop());
	}, [connections, personOf, selfId, localParticipant, dispatchToastMessage, t, federation]);

	const remoteHands = federation?.hands;
	const knownRemoteHandsRef = useRef<HandsMap | undefined>(undefined);

	// A hand already up when the reader arrives is not news, any more than a rebroadcast one is. Until the room's
	// hands are known there is nothing to compare with: the first ones seen are those already up.
	useEffect(() => {
		if (!remoteHands) {
			return;
		}
		const known = knownRemoteHandsRef.current;
		knownRemoteHandsRef.current = remoteHands;
		if (!known) {
			Object.keys(remoteHands).forEach((id) => announcedHandsRef.current.add(id));
			return;
		}

		Object.keys(known)
			.filter((id) => !(id in remoteHands))
			.forEach((id) => announcedHandsRef.current.delete(id));

		const raised = Object.keys(remoteHands).filter((id) => !announcedHandsRef.current.has(id));
		raised.forEach((id) => announcedHandsRef.current.add(id));
		if (raised.length > 0) {
			playHandRaiseChime();
		}
	}, [remoteHands]);

	const subscribeRemoteReactions = federation?.subscribeReactions;
	useEffect(
		() =>
			subscribeRemoteReactions?.(({ uid, emoji, reactionId }) => {
				setActiveReactions((prev) => [...prev, createReaction(uid, emoji, Date.now(), reactionId)]);
			}),
		[subscribeRemoteReactions],
	);

	// One interval rather than a timer per reaction, so a burst of them does not fan out into many timers.
	useEffect(() => {
		if (activeReactions.length === 0) return undefined;
		const handle = setInterval(() => {
			const now = Date.now();
			setActiveReactions((prev) => sweepReactions(prev, now));
		}, 1000);
		return () => clearInterval(handle);
	}, [activeReactions.length]);

	const sendReaction = useCallback(
		(emoji: string) => {
			const now = Date.now();
			const reactionId = reactionIdFor(localParticipant.identity, now);
			// Shown here at once: LiveKit does not deliver our own messages back to us.
			const reaction = createReaction(selfId, emoji, now, reactionId);
			setActiveReactions((prev) => [...prev, reaction]);
			void localParticipant.publishData(encode({ type: 'reaction', emoji, reactionId }), { reliable: false }).catch((err) => {
				console.warn('reaction publish failed', err);
			});
			federation?.react(emoji);
		},
		[localParticipant, selfId, federation],
	);

	useEffect(() => {
		if (!localHandRaised) return undefined;
		const rebroadcast = () => {
			void localParticipant
				.publishData(encode({ type: 'hand', raised: true, raisedAt: localRaisedAtRef.current, rebroadcast: true }), {
					reliable: true,
				})
				.catch((err) => {
					console.warn('raise-hand rebroadcast failed', err);
				});
		};
		connections.forEach(({ room }) => room.on(RoomEvent.ParticipantConnected, rebroadcast));
		return () => {
			connections.forEach(({ room }) => room.off(RoomEvent.ParticipantConnected, rebroadcast));
		};
	}, [connections, localParticipant, localHandRaised]);

	const toggleHand = useCallback(() => {
		const raised = !localHandRaised;
		const raisedAt = raised ? Date.now() : 0;
		localRaisedAtRef.current = raisedAt;
		setLocalHandRaised(raised);
		if (raised) {
			playHandRaiseChime();
		}
		setHandsMap((prev) => ({ ...prev, [selfId]: raisedAt }));
		void localParticipant.publishData(encode({ type: 'hand', raised, raisedAt }), { reliable: true }).catch((err) => {
			console.warn('raise-hand publish failed', err);
		});
		federation?.raiseHand(raised);
	}, [localHandRaised, localParticipant, selfId, federation]);

	const muteParticipant = useCallback(
		(personId: string) => {
			const target = targetOf(personId);
			if (!target) return;
			void localParticipant.publishData(encode({ type: 'mute', target }), { reliable: true }).catch((err: unknown) => {
				console.warn('mute request publish failed', err);
			});
		},
		[localParticipant, targetOf],
	);

	const raisedHands = useMemo(() => orderRaisedHands({ ...handsMap, ...(remoteHands ?? NO_HANDS) }), [handsMap, remoteHands]);

	// Someone who leaves leaves the queue, so the positions behind them stay right.
	useEffect(() => {
		const stops = connections.map(({ sfu, room }) => {
			const onDisconnect = (participant: RemoteParticipant) => {
				const owners = ownersOn(handOwnersRef.current, room);
				const personId = personOf(sfu, participant)?.id ?? owners.get(participant.identity);
				owners.delete(participant.identity);
				if (personId) {
					setHandsMap((prev) => dropHand(prev, personId));
				}
			};
			room.on(RoomEvent.ParticipantDisconnected, onDisconnect);
			return () => {
				room.off(RoomEvent.ParticipantDisconnected, onDisconnect);
			};
		});
		return () => stops.forEach((stop) => stop());
	}, [connections, personOf]);

	return { raisedHands, localHandRaised, activeReactions, toggleHand, sendReaction, muteParticipant };
};
