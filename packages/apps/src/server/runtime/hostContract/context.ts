import type { AppBridges } from '../../bridges';

export type UnhandledErrorKind = 'unhandledRejection' | 'uncaughtException';

/** What a handler or the middleware of the host contract reads for one app. */
export type HostContext = {
	/** The caller identity. A handler never takes it from the input. */
	appId: string;
	bridges: AppBridges;
	debug: debug.Debugger;
	/** The subprocess finished its start and accepts requests. */
	onReady: () => void;
	/** The subprocess logged a line. */
	onLog: (params: unknown[]) => void;
	/** The subprocess failed outside of any call. */
	onUnhandledError: (kind: UnhandledErrorKind, error: string) => Promise<void> | void;
};
