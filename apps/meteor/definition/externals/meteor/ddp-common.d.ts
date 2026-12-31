declare module 'meteor/ddp-common' {
	namespace DDPCommon {
		function stringifyDDP(msg: EJSONable): string;
		function parseDDP(msg: string): EJSONable;
		class MethodInvocation {
			twoFactorChecked?: boolean;

			constructor(options: {
				connection: {
					id: string;
					close: () => void;
					clientAddress: string;
					httpHeaders: Record<string, any>;
				} | null;
				isSimulation?: boolean;
				userId?: string;
			});
		}

		class Heartbeat {
			_seenPacket: boolean;

			messageReceived(): void;
		}
	}
}
