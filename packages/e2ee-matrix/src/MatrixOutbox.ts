export type MatrixDelivery = {
	uid: string;
	ts: number;
	current: () => boolean;
	wait: (cancel?: () => void) => void;
	posting: (sealed: MatrixSealed) => void;
};

export type MatrixReviewedSend = {
	peers: readonly string[];
	send: (delivery: MatrixDelivery) => Promise<'settled' | 'posted'>;
};

export type MatrixSealed = {
	id: string;
	ts: number;
	sessionId: string;
	review: (current: () => boolean) => Promise<MatrixReviewedSend | undefined>;
	ciphertext: string;
	forget: () => Promise<void>;
	retry: (current: () => boolean) => Promise<'settled' | 'posted'>;
};

export type MatrixSubmission = { id: string; rid: string; uid: string; tmid?: string; tshow?: boolean; text: string };
