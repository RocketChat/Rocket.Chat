import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

export type AudioRecorderBarProps = Omit<ComponentProps<'div'>, 'color' | 'is'>;

/**
 * The audio recorder's controls, laid over the message box's toolbar while it records.
 */
const AudioRecorderBar = (props: AudioRecorderBarProps) => (
	<Box display='flex' gap='x4' position='absolute' color='default' paddingInline='x4' paddingBlock='x12' {...props} />
);

export default AudioRecorderBar;
