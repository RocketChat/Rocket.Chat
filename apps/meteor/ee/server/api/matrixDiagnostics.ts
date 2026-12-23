import { ajv, type MatrixDiagnosticReport } from '@rocket.chat/rest-typings';

export const isMatrixDiagnosticReport = ajv.compile<MatrixDiagnosticReport>({
	type: 'object',
	properties: { backupStalled: { const: true }, decryptFailed: { const: true } },
	minProperties: 1,
	additionalProperties: false,
});
