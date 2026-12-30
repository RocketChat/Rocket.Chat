import type { IRoom } from '@rocket.chat/core-typings';
import { Icon } from '@rocket.chat/fuselage';
import { HeaderState } from '@rocket.chat/ui-client';
import { useTooltipClose, useTooltipOpen } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import { useE2EERoomProtection } from '../../../../hooks/useE2EEProtection';
import { useRoomEncryptionDetails } from './useRoomEncryptionDetails';

export type EncryptedProps = { room: IRoom };

const Encrypted = ({ room }: EncryptedProps) => {
	const openTooltip = useTooltipOpen();
	const closeTooltip = useTooltipClose();
	const { mode, label, open } = useRoomEncryptionDetails(room);
	const protection = useE2EERoomProtection(room);
	if (room.t === 'l' || mode === 'clear' || mode === 'checking' || (mode === 'native' && protection === 'none')) return null;

	return (
		<HeaderState
			icon={
				mode === 'unknown' ? (
					'question-mark'
				) : (
					<Icon name='key' size='x16' color={mode === 'matrix' ? 'status-font-on-service-2' : 'status-font-on-success'} />
				)
			}
			title={label}
			aria-label={label}
			aria-haspopup='dialog'
			onFocus={(event) => openTooltip(label, event.currentTarget)}
			onBlur={closeTooltip}
			onClick={open}
		/>
	);
};

export default memo(Encrypted);
