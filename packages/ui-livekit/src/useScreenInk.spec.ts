import type { InkShape } from '@rocket.chat/ui-conference/window';
import { act, renderHook } from '@testing-library/react';
import type { LocalParticipant, Room } from 'livekit-client';
import { RoomEvent, Track } from 'livekit-client';

import type { CallDataMessage } from './callDataProtocol.js';
import { encodeMessage, parseMessage } from './callDataProtocol.js';
import { useScreenInk } from './useScreenInk.js';

const line: InkShape = {
	id: 'line',
	tool: 'line',
	color: 'red',
	points: [
		[0, 0],
		[0.5, 0.5],
	],
};
const circle: InkShape = {
	id: 'circle',
	tool: 'circle',
	color: 'blue',
	points: [
		[0, 0],
		[1, 1],
	],
};

const listeners = new Map<string, Set<(...args: any[]) => void>>();
const room = {
	on: (event: string, listener: (...args: any[]) => void) => listeners.set(event, (listeners.get(event) ?? new Set()).add(listener)),
	off: (event: string, listener: (...args: any[]) => void) => listeners.get(event)?.delete(listener),
} as unknown as Room;
const emit = (event: RoomEvent, ...args: unknown[]) => act(() => listeners.get(event)?.forEach((listener) => listener(...args)));

const publishData = jest.fn(async (_payload: Uint8Array, _options: { reliable?: boolean; destinationIdentities?: string[] }) => undefined);
const me = { identity: 'me', publishData } as unknown as LocalParticipant;

const published = () => publishData.mock.calls.map(([payload, options]) => ({ message: parseMessage(payload), ...options }));
const receive = (message: CallDataMessage, identity: string, sharing = true) =>
	emit(RoomEvent.DataReceived, encodeMessage(message), {
		identity,
		getTrackPublication: (source: Track.Source) => (sharing && source === Track.Source.ScreenShare ? {} : undefined),
	});

const renderInk = (sharing = true) => renderHook(({ sharing }) => useScreenInk(room, me, sharing), { initialProps: { sharing } });

beforeEach(() => {
	listeners.clear();
	publishData.mockClear();
});

it('shows the reader what they drew at once, and sends it to everyone', () => {
	const { result } = renderInk();

	act(() => result.current.draw(line));

	expect(result.current.shapes).toEqual({ me: [line] });
	expect(published()).toEqual([{ message: { type: 'ink', op: 'draw', shape: line }, reliable: true, destinationIdentities: undefined }]);
});

it('sends what the reader erases and clears', () => {
	const { result } = renderInk();
	act(() => result.current.draw(line));
	act(() => result.current.draw(circle));

	act(() => result.current.erase('line'));
	expect(result.current.shapes).toEqual({ me: [circle] });

	act(() => result.current.clear());
	expect(result.current.shapes).toEqual({});
	expect(
		published()
			.slice(2)
			.map(({ message }) => message),
	).toEqual([
		{ type: 'ink', op: 'erase', id: 'line' },
		{ type: 'ink', op: 'clear' },
	]);
});

// Nothing in a message says whose screen it is for: it is always the sender's, so nobody draws on another's screen.
it('files what arrives under whoever sent it', () => {
	const { result } = renderInk();
	act(() => result.current.draw(line));

	receive({ type: 'ink', op: 'draw', shape: circle }, 'ada');
	receive({ type: 'ink', op: 'clear' }, 'bob');

	expect(result.current.shapes).toEqual({ me: [line], ada: [circle] });
});

it('forgets a drawing when its share ends', () => {
	const { result, rerender } = renderInk();
	act(() => result.current.draw(line));
	receive({ type: 'ink', op: 'draw', shape: circle }, 'ada');

	emit(RoomEvent.TrackUnpublished, { source: Track.Source.Camera }, { identity: 'ada' });
	expect(result.current.shapes.ada).toEqual([circle]);

	emit(RoomEvent.TrackUnpublished, { source: Track.Source.ScreenShare }, { identity: 'ada' });
	expect(result.current.shapes).toEqual({ me: [line] });

	rerender({ sharing: false });
	expect(result.current.shapes).toEqual({});
});

// The end of a share and the last of its ink travel apart, so the ink can be the one to arrive second.
it('takes no ink from someone who is not sharing a screen', () => {
	const { result } = renderInk();
	receive({ type: 'ink', op: 'draw', shape: circle }, 'ada');
	emit(RoomEvent.TrackUnpublished, { source: Track.Source.ScreenShare }, { identity: 'ada' });

	receive({ type: 'ink', op: 'draw', shape: line }, 'ada', false);

	expect(result.current.shapes).toEqual({});
});

// The data channel does not replay, so whoever arrives mid-share would otherwise see a screen with nothing on it.
it('sends the drawing again to whoever connects, and only to them', () => {
	const { result } = renderInk();
	act(() => result.current.draw(line));
	act(() => result.current.draw(circle));
	publishData.mockClear();

	emit(RoomEvent.ParticipantConnected, { identity: 'late' });

	expect(published()).toEqual([
		{ message: { type: 'ink', op: 'draw', shape: line }, reliable: true, destinationIdentities: ['late'] },
		{ message: { type: 'ink', op: 'draw', shape: circle }, reliable: true, destinationIdentities: ['late'] },
	]);
});
