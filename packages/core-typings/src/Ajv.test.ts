import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { schemas } from './Ajv';

type JsonSchema = { [key: string]: any };

const components = schemas.components.schemas as JsonSchema;

describe('REST component schemas', () => {
	it('documents components and their properties', () => {
		assert.equal(components.AlertBlock.description, 'A short notice about something the reader should know, styled by its level.');
		assert.equal(components.ContainerBlock.properties.title.description, 'At most 150 characters.');
		assert.equal(components.IMediaCall.properties.acceptedAt.description, 'The timestamp of the moment the callee accepted the call');
	});

	it('marks deprecated properties', () => {
		assert.equal(components.IMessage.properties.actionLinks.deprecated, true);
		assert.equal(components.IMessage.properties.file.deprecated, true);
		assert.equal(components.IRoom.properties.rolePrioritiesCreated.deprecated, true);
	});

	it('models message edit metadata and search-only score', () => {
		const { properties: messageProperties } = components.IMessage;
		const { properties: syncResultProperties } = components.IMessageSyncResult;
		const { properties: searchResultProperties } = components.IMessageSearchResult;
		const { properties: slashCommandProperties } = components.SlashCommand;
		const { properties: outgoingIntegrationProperties } = components.IOutgoingIntegration;

		assert.equal(messageProperties.editedAt.format, 'date-time');
		assert.deepEqual(Object.keys(messageProperties.editedBy.properties).sort(), ['_id', 'username']);
		assert.equal(messageProperties.text, undefined);
		assert.equal(syncResultProperties.text.type, 'string');
		assert.equal('score' in messageProperties, false);
		assert.equal(searchResultProperties.score.type, 'number');
		assert.ok(slashCommandProperties.result);
		assert.ok(outgoingIntegrationProperties._updatedBy);
	});

	it('renders nullable primitive fields without overlapping oneOf branches', () => {
		const {
			properties: { meetingUrl },
		} = components.ICalendarEvent;
		const { type, oneOf } = meetingUrl;
		assert.deepEqual(type, ['null', 'string']);
		assert.equal(oneOf, undefined);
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
