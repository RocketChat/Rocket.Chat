import type { ReactNode } from 'react';

import type { SelectionContract } from '../../types/Attributes.contract.js';

export type RadioButtonContract = SelectionContract & {
	labelChildren?: ReactNode;
};
