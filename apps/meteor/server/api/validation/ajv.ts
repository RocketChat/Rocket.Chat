import { schemas } from '@rocket.chat/core-typings';
import { ajv, ajvQuery } from '@rocket.chat/rest-typings';

for (const [key, schema] of Object.entries(schemas.components.schemas)) {
	const uri = `#/components/schemas/${key}`;
	ajv.addSchema(schema, uri);
	ajvQuery.addSchema(schema, uri);
}
