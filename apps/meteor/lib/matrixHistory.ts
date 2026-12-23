export const MAX_MATRIX_HISTORY_IDS = 100;

export type MatrixHistoryAbsences = {
	uid: string;
	roomId: string;
	events: string[];
};
