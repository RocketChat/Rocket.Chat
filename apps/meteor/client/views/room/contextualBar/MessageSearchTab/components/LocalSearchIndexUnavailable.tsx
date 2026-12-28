import { Button, Callout } from '@rocket.chat/fuselage';
import type { E2EESearchStatus, TranslationKey } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import LocalSearchIndexStatusPanel from '../layout/LocalSearchIndexStatusPanel';

/** Why encrypted messages are not searched while no index can be searched. */
const noIndexNotes = {
	closed: 'E2E_Local_Search_Index_Closed',
	opening: 'E2E_Local_Search_Index_Closed',
	open: 'E2E_Local_Search_Index_Updating',
	failed: 'E2E_Local_Search_Index_Failed',
	unavailable: 'E2E_Local_Search_Unavailable',
} as const satisfies Record<E2EESearchStatus, TranslationKey>;

export type LocalSearchIndexUnavailableProps = {
	status: E2EESearchStatus;
	onOpenSettings: () => void;
};

/** Tells why the encrypted messages of the room are not searched on this device. */
const LocalSearchIndexUnavailable = ({ status, onOpenSettings }: LocalSearchIndexUnavailableProps) => {
	const { t } = useTranslation();

	return (
		<LocalSearchIndexStatusPanel>
			<Callout
				type='warning'
				data-qa='local-search-index-unavailable'
				actions={
					status === 'unavailable' ? (
						<Button size='small' onClick={onOpenSettings}>
							{t('E2E_Local_Search_Open_Settings')}
						</Button>
					) : undefined
				}
			>
				{t(noIndexNotes[status])}
			</Callout>
		</LocalSearchIndexStatusPanel>
	);
};

export default LocalSearchIndexUnavailable;
