import { useContext } from 'react';

import { ConnectionStatusContext } from '../ConnectionStatusContext.js';

export const useConnectionSessionId = (): string | undefined => useContext(ConnectionStatusContext).sessionId;
