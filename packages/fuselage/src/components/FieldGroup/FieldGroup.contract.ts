import type { DisplayContract } from '../../types/Display.contract.js';

export type FieldGroupContract = DisplayContract & {
	/** Disables the controls inside the group, except those inside its first legend. */
	disabled?: boolean;
};
