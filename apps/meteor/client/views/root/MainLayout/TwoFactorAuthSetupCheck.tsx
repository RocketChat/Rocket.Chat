import { useLayout } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { lazy } from 'react';

import { useRequire2faSetup } from '../../hooks/useRequire2faSetup';
import AppFrame from './layout/AppFrame';
import MainContent from './layout/MainContent';

const AccountSecurityPage = lazy(() => import('../../account/security/AccountSecurityPage'));

export type TwoFactorAuthSetupCheckProps = { children: ReactNode };

const TwoFactorAuthSetupCheck = ({ children }: TwoFactorAuthSetupCheckProps) => {
	const { isEmbedded: embeddedLayout } = useLayout();
	const require2faSetup = useRequire2faSetup();

	if (require2faSetup) {
		return (
			<AppFrame embedded={embeddedLayout}>
				<MainContent>
					<AccountSecurityPage matrixDevicesEnabled={false} />
				</MainContent>
			</AppFrame>
		);
	}

	return children;
};

export default TwoFactorAuthSetupCheck;
