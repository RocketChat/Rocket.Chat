import { Icon, Stack, Text } from '@rocket.chat/fuselage';
import { MessageFooterCallout } from '@rocket.chat/ui-composer';
import { Trans } from 'react-i18next';

const ComposerAirGappedRestricted = () => {
	return (
		<MessageFooterCallout color='default'>
			<Stack direction='row' align='center' gap={4}>
				<Icon name='warning' size={20} />
				<Text is='span' fontScale='p2'>
					<Trans i18nKey='Composer_readonly_airgapped'>
						<Text is='strong' fontScale='p2b'>
							Workspace in read-only mode.
						</Text>
						Admins can restore full functionality by connecting it to internet or upgrading to a premium plan.
					</Trans>
				</Text>
			</Stack>
		</MessageFooterCallout>
	);
};

export default ComposerAirGappedRestricted;
