import type { VideoConferenceCapabilities } from '@rocket.chat/core-typings';
import { Box } from '@rocket.chat/fuselage';
import { Field, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage-forms';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import CallParticipants from '../components/CallParticipants.js';
import type { PreflightMedia } from '../context/definitions.js';
import type { CallPreferences } from '../hooks/useCallDevicesInitialState.js';
import { useCallDevicesInitialState } from '../hooks/useCallDevicesInitialState.js';
import PreflightActions from '../preflight/PreflightActions.js';
import PreflightLayout from '../preflight/PreflightLayout.js';
import PreflightRingChoice from '../preflight/PreflightRingChoice.js';

type ConferencePreflightProps = {
	name: string;
	action: 'start' | 'join';
	isDirect: boolean;
	canName: boolean;
	defaultName?: string;
	participants?: ComponentProps<typeof CallParticipants>;
	capabilities: VideoConferenceCapabilities;
	canChooseRinging?: boolean;
	/**
	 * Whether the call this screen confirms is on its way. Both callers already hold it — confirming starts a
	 * mutation in each — so the button reads their state rather than keeping a second copy that nothing resets.
	 */
	confirming?: boolean;
	onConfirm: (preferences: CallPreferences, name: string, ring: boolean) => void;
	onCancel: () => void;
	/**
	 * How to open the reader's own camera, or `null` where the application cannot. Used only for a provider that
	 * runs the call in here, since no other can be told which devices to use.
	 */
	media: PreflightMedia | null;
};

const ConferencePreflight = ({
	name,
	action,
	isDirect,
	canName,
	defaultName,
	participants,
	capabilities,
	canChooseRinging = false,
	confirming = false,
	onConfirm,
	onCancel,
	media,
}: ConferencePreflightProps) => {
	const { t } = useTranslation();
	// `useCallDevicesInitialState` already carries the ring habit — it calls `useCallRingPreference` itself.
	// Calling that again here put a second `useLocalStorage` subscriber on the same key, only one of which drove
	// this screen's state, leaving two sources of truth for one answer.
	const { preferences, ring, toggle, toggleRing } = useCallDevicesInitialState(capabilities);

	const [title, setTitle] = useState(defaultName ?? name);

	const heading = (() => {
		if (action === 'start') {
			return isDirect ? t('Start_conference_with__name__', { name }) : t('Start_a_new_conference');
		}

		return isDirect ? t('Join_conference_with__name__', { name }) : t('Join_the_conference');
	})();

	const confirmLabel = (() => {
		if (action === 'join') {
			return t('Join_call');
		}

		return isDirect ? t('Call__name__', { name }) : t('Start_call');
	})();

	return (
		<PreflightLayout
			capabilities={capabilities}
			media={media}
			preferences={preferences}
			onToggle={toggle}
			onSubmit={() => onConfirm(preferences, title.trim() || name, ring)}
			heading={
				// An `h2`, not a `div` at heading size: it is the screen's heading and has to be findable as one.
				<Box is='h2' fontScale='h2' color='default'>
					{heading}
				</Box>
			}
			actions={<PreflightActions confirmLabel={confirmLabel} confirming={confirming} onCancel={onCancel} />}
		>
			{canName && (
				<Field>
					<FieldLabel>{t('Call_name')}</FieldLabel>
					<FieldRow>
						<TextInput
							value={title}
							placeholder={defaultName ?? name}
							onChange={(event) => setTitle((event.target as HTMLInputElement).value)}
						/>
					</FieldRow>
				</Field>
			)}

			{action === 'join' && participants && (
				<Box display='flex' flexDirection='column' alignItems='center'>
					<Box fontScale='c1' color='hint'>
						{t('People_in_the_call')}
					</Box>
					<Box marginBlockStart='x8'>
						<CallParticipants {...participants} size='large' />
					</Box>
				</Box>
			)}

			{action === 'start' && canChooseRinging && <PreflightRingChoice ring={ring} onToggle={toggleRing} />}

			{/* Only where a ring is actually going out, or this promises a notification nobody will get. */}
			{action === 'start' && isDirect && canChooseRinging && ring && (
				<Box fontScale='p2' color='hint' textAlign='center'>
					{t('__name__will_be_notified_when_you_start_the_call', { name })}
				</Box>
			)}
		</PreflightLayout>
	);
};

export default ConferencePreflight;
