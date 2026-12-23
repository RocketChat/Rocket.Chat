import type { MatrixDeviceRequest, MatrixDeviceResult, MatrixOperations } from './matrixOperations';

export type {
	MatrixAccountOperations,
	MatrixDeviceRequest,
	MatrixDeviceResult,
	MatrixOperations,
	MatrixRoomOperations,
} from './matrixOperations';

export type FederationVerifyMatrixIdProps = {
	matrixIds: string[];
};

export type MatrixDiagnosticReport = { backupStalled?: true; decryptFailed?: true };

export type MatrixDeliveryPage = { destination?: string; after?: string; limit?: number };
export type MatrixDeliveryRetry = { destination: string; sequence: number; barrier?: boolean };
export type MatrixDeliveryStatus = {
	destination: string;
	sequence: number;
	pending: number;
	oldestAge: number;
	attempts: number;
	blocked?: 'requires-client-retry' | 'authorization-revoked' | 'cancellation-refused';
	refusalStatus?: number;
	barrier: boolean;
	inFlight: boolean;
	retryAfter: number;
};

export type FederationEndpoints = {
	'/v1/federation.delivery': {
		GET: (params: MatrixDeliveryPage) => { destinations: MatrixDeliveryStatus[]; more: boolean };
	};
	'/v1/federation.delivery.retry': {
		POST: (params: MatrixDeliveryRetry) => { scheduled: boolean };
	};
	'/v1/federation.e2ee': {
		POST: <T extends MatrixDeviceRequest>(params: T) => { result: MatrixDeviceResult<T> };
	};
	'/v1/federation.e2ee.resume': {
		POST: (params: { deviceId: string; signature: string }) => { result: { resumed: boolean } };
	};
	'/v1/federation.e2ee.enable': {
		POST: (params: { rid: string; roomId: string }) => { result: { roomId: string; algorithm: 'm.megolm.v1.aes-sha2' } };
	};
	'/v1/federation.e2ee.diagnostics': {
		POST: (params: MatrixDiagnosticReport) => { result: Record<string, never> };
	};
	'/v1/federation.e2ee.reset': {
		POST: (params: { deviceId: string; body: MatrixOperations['resetIdentity']['body'] }) => {
			result: MatrixOperations['resetIdentity']['result'];
		};
	};
	'/v1/federation/matrixIds.verify': {
		GET: (params: FederationVerifyMatrixIdProps) => { results: Record<string, string> };
	};
};
