import { css } from '@rocket.chat/css-in-js';
import { Stack, useStyle } from '@rocket.chat/fuselage';
import zIndex from '@rocket.chat/fuselage-tokens/dist/zIndex.json' with { type: 'json' };
import type { Ref } from 'react';

/*
 * Kept clear of a phone's notch on whichever side it is. Only what it holds takes clicks, so the call stays
 * usable around it.
 */
const hostStyles = css`
	position: absolute;
	z-index: ${zIndex.sticky};
	inset-block: 0;
	inset-inline-end: max(0.75rem, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px));
	overflow-y: clip;
	width: min(20rem, calc(100% - 2 * max(0.75rem, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px))));
	padding-block: 0.75rem;
	pointer-events: none;

	& > * {
		pointer-events: auto;
	}
`;

export type CallStageNoticesHostProps = {
	ref: Ref<HTMLElement>;
};

/** Where `CallStageNoticesPortal` draws over the call. What does not fit is clipped rather than drawn over the call's controls. */
const CallStageNoticesHost = ({ ref }: CallStageNoticesHostProps) => <Stack ref={ref} className={useStyle(hostStyles)} />;

export default CallStageNoticesHost;
