import type { VideoConferenceCapabilities } from '@rocket.chat/core-typings';
import { css } from '@rocket.chat/css-in-js';
import { Box, ButtonGroup } from '@rocket.chat/fuselage';
import { useBreakpoints, useMediaQuery } from '@rocket.chat/fuselage-hooks';
import { ToggleButton } from '@rocket.chat/ui-media';
import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import PreflightCameraPlaceholder from '../components/PreflightCameraPlaceholder.js';
import type { PreflightMedia } from '../context/definitions.js';
import type { CallPreferences } from '../hooks/useCallDevicesInitialState.js';
import PreflightDevices from './PreflightDevices.js';
import PreflightPreview from './PreflightPreview.js';
import PreviewMediaProvider from './PreviewMediaProvider.js';

/**
 * The camera tile: 16:9, and black, because that is what a camera with nothing to show looks like. Width leads
 * while there is height to spare; on a short viewport height leads instead, or the tile crowds out the actions.
 */
const previewTileStyle = css`
	width: 100%;
	aspect-ratio: 16 / 9;
	background-color: #000;

	@media (max-height: 620px) {
		width: auto;
		max-width: 100%;
		height: min(52dvh, 300px);
	}
`;

// Kept equal to the sizes the layout below is given.
const DETAILS_COLUMN_WIDTH = 320;
const COLUMN_GAP = 48;
const INLINE_PADDING = 24;
/** Narrower than this, a camera can't be made out in the preview. */
const MIN_PREVIEW_WIDTH = 284;
const MIN_COLUMNS_WIDTH = MIN_PREVIEW_WIDTH + COLUMN_GAP + DETAILS_COLUMN_WIDTH + 2 * INLINE_PADDING;

export type PreflightLayoutProps = {
	capabilities: VideoConferenceCapabilities;
	/**
	 * How to open the reader's own camera, or `null` where the application cannot. Used only for a provider that
	 * runs the call in here, since no other can be told which devices to use.
	 */
	media: PreflightMedia | null;
	/** Whether the call will be entered with the mic and the camera on. */
	preferences: CallPreferences;
	onToggle: (device: keyof CallPreferences) => void;
	onSubmit: () => void;
	/** What the screen is for, centred above the rest. */
	heading: ReactNode;
	/** What the screen asks before entering the call, one choice under another. */
	children?: ReactNode;
	/** The buttons that answer it. */
	actions: ReactNode;
};

/** A screen before a call: the reader's camera and devices beside what the screen asks of them. */
const PreflightLayout = ({ capabilities, media, preferences, onToggle, onSubmit, heading, children, actions }: PreflightLayoutProps) => {
	const { t } = useTranslation();

	// Side by side once there is room for both; stacked below that, with the preview still first. Height as well
	// as width, because stacking on a landscape phone spends what little height it has on the preview.
	const wideEnough = useBreakpoints().includes('md');
	const shortAndWide = useMediaQuery(`(max-height: 620px) and (min-width: ${MIN_COLUMNS_WIDTH}px)`);
	const columns = wideEnough || shortAndWide;

	// Offering the choice to a provider at an address of its own would be a promise this screen cannot keep.
	const deviceMedia = capabilities.embedded ? media : null;

	const previewColumn = (
		<Box display='flex' flexDirection='column' alignItems='center' width='100%' maxWidth='x700' minWidth={0}>
			<Box
				position='relative'
				width='100%'
				display='flex'
				flexDirection='column'
				alignItems='center'
				justifyContent='center'
				borderRadius='large'
				overflow='hidden'
				className={previewTileStyle}
			>
				{deviceMedia ? (
					<PreflightPreview />
				) : (
					<PreflightCameraPlaceholder
						cam={preferences.cam}
						note={preferences.cam ? t('Choose_your_camera_and_microphone_inside_the_call') : undefined}
					/>
				)}

				<Box position='absolute' insetBlockEnd={12} display='flex' justifyContent='center'>
					<ButtonGroup>
						{capabilities.mic && (
							<ToggleButton
								label={t('Microphone')}
								icons={['mic', 'mic-off']}
								titles={[t('Microphone'), t('Microphone')]}
								pressed={!preferences.mic}
								// Pressed while the device is on, whichever way it is drawn: a screen reader must not hear a live mic as idle.
								aria-pressed={preferences.mic}
								dangerWhenPressed
								size='large'
								onToggle={() => onToggle('mic')}
							/>
						)}
						{capabilities.cam && (
							<ToggleButton
								label={t('Camera')}
								icons={['video', 'video-off']}
								titles={[t('Camera'), t('Camera')]}
								pressed={!preferences.cam}
								aria-pressed={preferences.cam}
								dangerWhenPressed
								size='large'
								onToggle={() => onToggle('cam')}
							/>
						)}
					</ButtonGroup>
				</Box>
			</Box>

			{/* Below the preview rather than on it: which device is a setting, not a control reached for mid-thought,
					    and a device's name needs more room than the tile's corner has. */}
			{deviceMedia && <PreflightDevices />}
		</Box>
	);

	/** Typed from the Box it is given to, which submits its own event type rather than React's. */
	const handleSubmit: NonNullable<ComponentProps<typeof Box>['onSubmit']> = (event) => {
		event.preventDefault();
		onSubmit();
	};

	return (
		// A form, so Enter in a field does what the button does. The device toggles are `IconButton`s, which
		// Fuselage types as `button`, so they stay toggles rather than becoming submits.
		<Box is='form' onSubmit={handleSubmit} display='flex' flexDirection='column' flexGrow={1} minHeight={0} overflowY='auto'>
			{/* No `minHeight={0}` here, deliberately. Shrinking this below its content let `justify-content: center`
			    push the overflow out of *both* ends: the top of the tile went above the scroll origin, where nothing
			    can reach it, and Cancel fell off the bottom. Left at `auto`, the content sets the floor — the form
			    above simply scrolls past it — and the centring still applies whenever there is room to spare. */}
			<Box
				display='flex'
				flexDirection={columns ? 'row' : 'column'}
				alignItems='center'
				justifyContent='center'
				flexGrow={1}
				paddingInline='x24'
				paddingBlock='x24'
				gap={columns ? 48 : 'x32'}
			>
				{deviceMedia ? (
					<PreviewMediaProvider capabilities={capabilities} media={deviceMedia}>
						{previewColumn}
					</PreviewMediaProvider>
				) : (
					previewColumn
				)}
				<Box display='flex' flexDirection='column' gap='x24' width='100%' maxWidth='x320' flexShrink={0}>
					<Box display='flex' flexDirection='column' gap='x16'>
						<Box display='flex' flexDirection='column' alignItems='center' gap='x16' textAlign='center'>
							{heading}
						</Box>
						{children}
					</Box>
					{actions}
				</Box>
			</Box>
		</Box>
	);
};

export default PreflightLayout;
