import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { drawMatrixQr } from './matrixVerificationQr.js';

export type MatrixQrDisplayProps = { pixels: Uint8ClampedArray };

const MatrixQrDisplay = ({ pixels }: MatrixQrDisplayProps) => {
	const { t } = useTranslation();
	const draw = useCallback(
		(canvas: HTMLCanvasElement | null) => {
			if (canvas) {
				drawMatrixQr(canvas, pixels);
			}
		},
		[pixels],
	);
	return <canvas ref={draw} role='img' aria-label={t('Federation_Matrix_Verify_qr')} data-testid='matrix-verify-qr' />;
};

export default memo(
	MatrixQrDisplay,
	({ pixels: a }, { pixels: b }) => a === b || (a.length === b.length && a.every((byte, i) => byte === b[i])),
);
