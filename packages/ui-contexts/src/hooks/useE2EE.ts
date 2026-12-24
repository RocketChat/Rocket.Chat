import { useContext } from 'react';

import { E2EEContext } from '../E2EEContext';
import type { E2EEContextValue } from '../E2EEContext';

/** The end-to-end encryption of the user and their rooms. */
export const useE2EE = (): E2EEContextValue => useContext(E2EEContext);
