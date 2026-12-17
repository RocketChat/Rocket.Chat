import type { VideoConferenceCapabilities } from '@rocket.chat/core-typings';
import { Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { PreflightMedia } from '../context/definitions.js';
import type { CallPreferences } from '../hooks/useCallDevicesInitialState.js';
import { useCallDevicesInitialState } from '../hooks/useCallDevicesInitialState.js';
import PreflightActions from '../preflight/PreflightActions.js';
import PreflightLayout from '../preflight/PreflightLayout.js';
import PreflightRingChoice from '../preflight/PreflightRingChoice.js';

export type ConferenceLinkPreflightProps = {
	/** The link's name, which the conference started from it takes. */
	title: string;
	capabilities: VideoConferenceCapabilities;
	/** Whether starting may ring the room's members: only a room that rings, for someone allowed to ring. */
	canChooseRinging?: boolean;
	/** Whether the conference this screen starts is on its way. */
	confirming?: boolean;
	onConfirm: (preferences: CallPreferences, ring: boolean) => void;
	onCancel: () => void;
	/**
	 * How to open the reader's own camera, or `null` where the application cannot. Used only for a provider that
	 * runs the call in here, since no other can be told which devices to use.
	 */
	media: PreflightMedia | null;
};

/** The preflight of a conference link nobody has started yet: confirming starts its conference. */
const ConferenceLinkPreflight = ({
	title,
	capabilities,
	canChooseRinging = false,
	confirming = false,
	onConfirm,
	onCancel,
	media,
}: ConferenceLinkPreflightProps) => {
	const { t } = useTranslation();
	const { preferences, ring, toggle, toggleRing } = useCallDevicesInitialState(capabilities);

	return (
		<PreflightLayout
			capabilities={capabilities}
			media={media}
			preferences={preferences}
			onToggle={toggle}
			onSubmit={() => onConfirm(preferences, ring)}
			heading={
				<>
					<Text is='h2' fontScale='h2' color='default'>
						{t('Start_a_new_conference')}
					</Text>
					<Text is='h3' fontScale='h3' color='default' breakWords>
						{title}
					</Text>
				</>
			}
			actions={<PreflightActions confirmLabel={t('Start_call')} confirming={confirming} onCancel={onCancel} />}
		>
			{canChooseRinging && <PreflightRingChoice ring={ring} onToggle={toggleRing} />}
		</PreflightLayout>
	);
};

export default ConferenceLinkPreflight;
