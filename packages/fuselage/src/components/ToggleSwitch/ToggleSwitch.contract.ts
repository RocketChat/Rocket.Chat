import type { ReactNode } from 'react';

import type { SelectionContract } from '../../types/Attributes.contract.js';

export type ToggleSwitchContract = SelectionContract & {
	labelChildren?: ReactNode;
};
