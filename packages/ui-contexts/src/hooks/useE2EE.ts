import { useContext } from 'react';

import { E2EEContext } from '../E2EEContext.js';
import type { E2EEContextValue } from '../E2EEContext.js';

export const useE2EE = (): E2EEContextValue => useContext(E2EEContext);
