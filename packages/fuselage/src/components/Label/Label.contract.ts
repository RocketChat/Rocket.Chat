import type { DisplayContract } from '../../types/Display.contract.js';

export type LabelContract = DisplayContract & {
	disabled?: boolean;
	required?: boolean;
};
