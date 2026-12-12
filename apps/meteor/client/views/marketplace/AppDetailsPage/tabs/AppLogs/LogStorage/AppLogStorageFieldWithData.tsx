import AppLogStorageFieldForApp from './AppLogStorageFieldForApp';

export type AppLogStorageFieldWithDataProps = { appId: string };

// Keyed by app, so a save still in flight when the admin opens another app stays with the app it was made for
const AppLogStorageFieldWithData = ({ appId }: AppLogStorageFieldWithDataProps) => <AppLogStorageFieldForApp key={appId} appId={appId} />;

export default AppLogStorageFieldWithData;
