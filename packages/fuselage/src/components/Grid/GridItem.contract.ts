import type { ContainerContract } from '../../types/Container.contract.js';

export type GridItemContract = ContainerContract & {
	xs?: 1 | 2 | 3 | 4;
	sm?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
	md?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
	lg?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
	xl?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
};
