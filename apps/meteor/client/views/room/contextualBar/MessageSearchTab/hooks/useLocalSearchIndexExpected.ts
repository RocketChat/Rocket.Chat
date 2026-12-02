import { useE2EESearchSettings } from '../../../../../hooks/useE2EESearchSettings';
import { getSearchIndexBackend } from '../../../../../lib/e2eeSearch/desktopSearchIndexBackend';

/** Whether this device searches encrypted rooms in its local index: the user turned it on and the app has an index. */
export const useLocalSearchIndexExpected = (): boolean => useE2EESearchSettings()?.enabled === true && !!getSearchIndexBackend();
