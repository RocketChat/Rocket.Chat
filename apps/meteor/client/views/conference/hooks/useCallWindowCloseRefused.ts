import { useSyncExternalStore } from 'react';

import { closeRefusedStore } from '../lib/closeRefusedStore';

/** Whether this window was asked to close and is still here, so closing it is left to the reader. */
export const useCallWindowCloseRefused = (): boolean => useSyncExternalStore(closeRefusedStore.subscribe, closeRefusedStore.getSnapshot);
