import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { schemas } from './Ajv';
import { hasRoomNativeFederation, IRoomSchema, isRoomNativeFederated } from './IRoom';

type JsonSchema = { [key: string]: any };

const components = schemas.components.schemas as JsonSchema;

describe('REST component schemas', () => {
	it('documents components and their properties', () => {
		assert.equal(components.AlertBlock.description, 'A short notice about something the reader should know, styled by its level.');
		assert.equal(components.ContainerBlock.properties.title.description, 'At most 150 characters.');
		assert.equal(components.IMediaCall.properties.acceptedAt.description, 'The timestamp of the moment the callee accepted the call');
	});

	it('preserves pending Matrix encryption without treating the room as provisioned', () => {
		const encryption = { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_ms: 5000, rotation_period_msgs: 10 };
		const pending = { version: 1, encryption };
		const complete = { ...pending, mrid: '!group:example.org', origin: 'example.org' };
		const schema = IRoomSchema.pick({ federated: true, federation: true });
		for (const federation of [pending, complete]) {
			const room = schema.parse({ federated: true, federation });
			assert.deepEqual(room.federation, federation);
			assert.equal(hasRoomNativeFederation(room), true);
			assert.equal(isRoomNativeFederated(room), federation === complete);
		}
	});

	it('marks deprecated properties', () => {
		assert.equal(components.IMessage.properties.actionLinks.deprecated, true);
		assert.equal(components.IMessage.properties.file.deprecated, true);
		assert.equal(components.IRoom.properties.rolePrioritiesCreated.deprecated, true);
	});

	it('names the discriminator of encrypted content', () => {
		assert.deepEqual(components.EncryptedContent.discriminator, { propertyName: 'algorithm' });
		assert.equal(components.EncryptedContent.type, 'object');
	});

	it('only accepts objects as the encrypted content of an attachment', () => {
		assert.equal(components.MessageAttachmentDefault.properties.content.type, 'object');
	});

	it('leaves out properties that can only be undefined', () => {
		assert.equal('value' in components.Emoji.oneOf[1].properties, false);
		assert.equal('thumb' in components.PreviewBlockWithPreview.properties, false);
		assert.equal('thumb' in components.PreviewBlock.properties, true);
	});

	it('keeps `Image` for the preview image, apart from the markdown one', () => {
		assert.deepEqual(Object.keys(components.Image.properties), ['url', 'dimensions']);
		assert.equal(components.PreviewBlockWithPreview.properties.preview.$ref, '#/components/schemas/Image');
		assert.equal(components.MarkdownImage.properties.type.const, 'IMAGE');
	});
});
