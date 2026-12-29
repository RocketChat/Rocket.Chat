import { describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { getEmojiData } from './generateEmojiData';
import { shortnameToUnicode } from './shortnameToUnicode';

describe('shortnameToUnicode', () => {
	it('should convert native shortnames to unicode', () => {
		expect(shortnameToUnicode('Hello :smile: :heart:')).to.equal('Hello 😄 ❤️');
	});

	it('should convert legacy emojione shortnames to unicode', () => {
		// Guards that this shortname only resolves through the legacy map
		expect(getEmojiData().emojiList[':bride_with_veil:']).to.be.undefined;

		expect(shortnameToUnicode(':bride_with_veil:')).to.equal('👰');
	});

	it('should leave unknown shortnames as they are', () => {
		expect(shortnameToUnicode('Hello :not_an_emoji:')).to.equal('Hello :not_an_emoji:');
	});

	describe('with a transform', () => {
		it('should call it with the shortname including colons', () => {
			const transform = sinon.stub<[string], undefined>().returns(undefined);

			shortnameToUnicode('Hello :smile:', transform);

			expect(transform.callCount).to.equal(1);
			sinon.assert.calledWithExactly(transform, ':smile:');
		});

		it('should prefer its result over a native emoji', () => {
			expect(shortnameToUnicode('Hello :troll: :smile:', (key) => (key === ':troll:' ? key : undefined))).to.equal('Hello :troll: 😄');
		});

		it('should prefer its result over a legacy emojione shortname', () => {
			expect(shortnameToUnicode(':bride_with_veil:', (key) => key)).to.equal(':bride_with_veil:');
		});

		it('should fall back to native conversion when it returns undefined', () => {
			expect(shortnameToUnicode('Hello :smile:', () => undefined)).to.equal('Hello 😄');
		});

		it('should also be asked about unknown shortnames', () => {
			const transform = sinon.stub<[string], string>().returns('custom');

			expect(shortnameToUnicode(':not_an_emoji:', transform)).to.equal('custom');
			sinon.assert.calledWithExactly(transform, ':not_an_emoji:');
		});

		it('should use an empty string result as the replacement', () => {
			expect(shortnameToUnicode('Hello :smile:!', () => '')).to.equal('Hello !');
		});
	});
});
