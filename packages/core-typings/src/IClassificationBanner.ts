export type ClassificationBannerStyle = 'classic';

/** Where a room shows its banner: above the header, or also below the composer. */
export type ClassificationBannerPosition = 'top' | 'topAndBottom';

export type ClassificationBannerSegment = {
	attrId: string;
	text: string;
};

export type ClassificationBannerPayload = {
	text: string;
	segments: ClassificationBannerSegment[];
	backgroundColor: string;
	color: string;
	style: ClassificationBannerStyle;
	position: ClassificationBannerPosition;
	uppercase: boolean;
	monospace: boolean;
};
