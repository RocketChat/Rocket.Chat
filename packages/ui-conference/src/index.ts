// What the rest of the application reads about calls: the ongoing calls, their ringing and sounds, and the modal that
// switches between them. The conference window itself is `@rocket.chat/ui-conference/window`, so it loads with its own
// screen.
export { OngoingCallsContext, defaultOngoingCallsContextValue, useOngoingCalls } from './context/OngoingCallsContext.js';
export type { OngoingCallsContextValue, CallRing } from './context/OngoingCallsContext.js';
export { CallSoundsContext, defaultCallSoundsContextValue, useCallSounds } from './context/CallSoundsContext.js';
export type { CallSoundsContextValue } from './context/CallSoundsContext.js';

export { default as OngoingCallsDropdown } from './views/OngoingCallsDropdown.js';
export { default as SwitchCallModal } from './components/SwitchCallModal.js';

export { useRinging, useIsRinging } from './hooks/useRinging.js';
export type { RingingCandidate } from './hooks/useRinging.js';
