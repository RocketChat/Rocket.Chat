import { Text } from '@rocket.chat/fuselage';
import { ExternalLink } from '@rocket.chat/ui-client';
import { Trans } from 'react-i18next';

import PageNotice from '../../../components/PageNotice';

const NewBot = () => (
	<PageNotice>
		<Text is='p' fontScale='h4'>
			<Trans
				i18nKey='additional_integrations_Bots'
				components={{ a: <ExternalLink to='https://github.com/RocketChat/hubot-rocketchat' /> }}
			/>
		</Text>
	</PageNotice>
);

export default NewBot;
