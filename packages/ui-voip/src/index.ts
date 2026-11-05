// What every screen reads about media calls. The call widgets and the call history are `@rocket.chat/ui-voip/views`,
// so they load with the screens that show them.
export { default as MediaCallProvider } from './providers/MediaCallProvider.js';

export {
	MediaCallInstanceContext,
	useMediaCallView,
	useWidgetExternalControls,
	usePeekMediaSessionState,
	usePeekMediaSessionPeerInfo,
	usePeekMediaSessionFeatures,
	usePeekMediaSessionHidden,
	VoipSoundsContext,
} from './context/index.js';
export type { PeekMediaSessionStateReturn, VoipSoundsContextValue } from './context/index.js';
export type { PeerInfo } from './context/index.js';
export { useMediaCallAction, useMediaCallOpenRoomTracker } from './hooks/index.js';

export { getHistoryMessagePayload } from './ui-kit/getHistoryMessagePayload.js';
