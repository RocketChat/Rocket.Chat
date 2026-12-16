import { isRecord } from './isRecord';

export function convertPathsIntoSubObjects(object: Record<string, any>): Record<string, any> {
	const newObject: Record<string, any> = {};

	for (const key of Object.keys(object)) {
		const value = object[key];
		if (value === undefined) {
			continue;
		}
		const keyProperties = key.split('.');
		if (!keyProperties.length) {
			continue;
		}

		let current = newObject;

		const finalProperty = keyProperties.pop() as string;
		for (const property of keyProperties) {
			const child = current[property];
			if (!isRecord(child) && !Array.isArray(child)) {
				current[property] = {};
			}

			current = current[property];
		}

		const existing = current[finalProperty];
		if (isRecord(existing) && isRecord(value)) {
			current[finalProperty] = { ...value, ...existing };
		} else if (!isRecord(existing) && !Array.isArray(existing)) {
			current[finalProperty] = value;
		}
	}

	return newObject;
}
