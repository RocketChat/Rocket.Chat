import { Button } from '@rocket.chat/fuselage';
import { useSessionDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import ComposerActions from './layout/ComposerActions';

const ComposerAnonymous = () => {
	const { t } = useTranslation();
	const setForceLogin = useSessionDispatch('forceLogin');

	return (
		<ComposerActions>
			<Button size='small' variant='primary' onClick={() => setForceLogin(true)}>
				{t('Sign_in_to_start_talking')}
			</Button>
		</ComposerActions>
	);
};

export default ComposerAnonymous;
