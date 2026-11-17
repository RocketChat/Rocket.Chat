import { useEmbeddedLayout } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { lazy } from 'react';

import { useRequire2faSetup } from '../../hooks/useRequire2faSetup';
import AppFrame from './layout/AppFrame';
import MainContent from './layout/MainContent';

const AccountSecurityPage = lazy(() => import('../../account/security/AccountSecurityPage'));

export type TwoFactorAuthSetupCheckProps = { children: ReactNode };

const TwoFactorAuthSetupCheck = ({ children }: TwoFactorAuthSetupCheckProps) => {
	const embeddedLayout = useEmbeddedLayout();
	const require2faSetup = useRequire2faSetup();

	if (require2faSetup) {
		return (
			<AppFrame embedded={embeddedLayout}>
				<MainContent>
					<AccountSecurityPage />
				</MainContent>
			</AppFrame>
		);
	}

	return children;
};

export default TwoFactorAuthSetupCheck;
