export const getCompatibilityScript = (customScript?: string) => `
	const Store = (function() {
		const store = {};
		return {
			set(key, val) {
				store[key] = val;
				return val;
			},
			get(key) {
				return store[key];
			},
		};
	})();

	const callHostFunction = async (hostFunction, args) => {
		const { value, error } = await hostFunction.apply(undefined, args, { arguments: { copy: true }, result: { promise: true } });

		if (error) {
			const { name, message, stack } = error.copy({ release: true });
			const ErrorClass = { __proto__: null, RangeError, ReferenceError, SyntaxError, TypeError }[name] || Error;
			const hostError = new ErrorClass(message);
			Object.defineProperty(hostError, 'name', { value: name, writable: true, configurable: true });
			hostError.stack = stack;
			throw hostError;
		}

		return value.copy({ release: true });
	};

	const reproxy = (reference) => {
		return new Proxy(reference, {
			get(target, p, receiver) {
				if (target !== reference || p === 'then') {
					return Reflect.get(target, p, receiver);
				}

				const data = reference.get(p);

				if (typeof data === 'object' && data instanceof ivm.Reference && data.typeof === 'function') {
					return (...args) => callHostFunction(data, args);
				}

				return data;
			}
		});
	};

	//url, options, allowSelfSignedCertificate
	const fetch = async (...args) => {
		const result = await callHostFunction(serverFetch, args);

		if (result && typeof result === 'object' && result.isProxy) {
			return reproxy(result);
		}

		return result;
	};

	${customScript}

	(function() {
		const instance = new Script();

		const functions = {
			...(typeof instance['prepare_outgoing_request'] === 'function' ? { prepare_outgoing_request : (...args) => instance.prepare_outgoing_request(...args) } : {}),
			...(typeof instance['process_outgoing_response'] === 'function' ? { process_outgoing_response : (...args) => instance.process_outgoing_response(...args) } : {}),
			...(typeof instance['process_incoming_request'] === 'function' ? { process_incoming_request : (...args) => instance.process_incoming_request(...args) } : {}),
		};

		return {
			...functions,
			availableFunctions: Object.keys(functions),
		}
	})();
`;
