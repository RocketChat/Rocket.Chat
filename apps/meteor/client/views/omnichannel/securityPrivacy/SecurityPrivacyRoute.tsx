import SettingsProvider from '../../../providers/SettingsProvider';
import EditableSettingsProvider from '../../admin/settings/EditableSettingsProvider';
import SecurityPrivacyPage from './SecurityPrivacyPage';

const SecurityPrivacyRoute = () => {
	return (
		<SettingsProvider>
			<EditableSettingsProvider>
				<SecurityPrivacyPage />
			</EditableSettingsProvider>
		</SettingsProvider>
	);
};

export default SecurityPrivacyRoute;
