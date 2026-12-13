import { describe, it } from 'node:test';

import { expect } from 'chai';

import { BeforeSaveBadWords } from './BeforeSaveBadWords';

const createMessage = (msg?: string) => ({
	_id: 'random',
	rid: 'GENERAL',
	ts: new Date(),
	u: {
		_id: 'userId',
		username: 'username',
	},
	_updatedAt: new Date(),
	msg: msg as string,
});

describe('Filter bad words before saving message', () => {
	it('should return same message if bad words not configured', async () => {
		const badWords = new BeforeSaveBadWords();

		const message = createMessage('hell');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('hell');
	});

	it("should return same message if no 'msg' property provided", async () => {
		const badWords = new BeforeSaveBadWords();

		const message = createMessage();

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal(undefined);
	});

	it('should return filter bad words from message when configured', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure();

		const message = createMessage('hell');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.equal('****');
	});

	it('should return same message if bad words disabled after configured', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure();

		badWords.disable();

		const message = createMessage('hell');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('hell');
	});

	it('should filter custom bad words', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('good');

		const message = createMessage('good');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('****');
	});

	it('should allow custom good words', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure(undefined, 'hell');

		const message = createMessage('hell');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('hell');
	});

	it('should filter non ascii bad words', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ');

		const message = createMessage('hell is バカ');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('**** is **');
	});

	it('should filter just the non ascii bad words', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ');

		const message = createMessage('バカ');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('**');
	});

	it('should filter non ascii bad words with punctuation', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ');

		const message = createMessage('バカ.');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('**.');
	});

	it('should not filter non ascii bad words, if part of another word ', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ');

		const message = createMessage('TESTバカTEST');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('TESTバカTEST');
	});

	it('should keep filtering non ascii bad words when another custom word contains regex syntax', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ,c++,f(ck');

		const message = createMessage('バカ');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('**');
	});

	it('should filter custom bad words containing regex syntax literally', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('f(ck');

		const message = createMessage('you f(ck');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('you ****');
	});

	it('should not treat a dot in a custom bad word as a wildcard', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('a.b');

		const message = createMessage('aXb a.b');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('aXb ***');
	});

	it('should filter custom bad words containing a hyphen', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('ex-boss');

		const message = createMessage('my ex-boss');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('my *******');
	});

	it('should not filter non ascii bad words listed as good words', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ,c++', 'バカ');

		const message = createMessage('バカ c++');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('バカ ***');
	});

	it('should match good words against non ascii bad words case-insensitively', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('Ärger', 'ärger');

		const message = createMessage('Ärger');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('Ärger');
	});

	it('should not filter good words that only match non ascii bad words through unicode case folding', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('ſ,ς', 's,σ');

		const message = createMessage('s σ');

		const result = await badWords.filterBadWords({ message });

		expect(result.msg).to.be.equal('s σ');
	});

	it('should stop filtering with the non ascii matcher when every custom bad word becomes a good word', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure('バカ');
		await badWords.configure('バカ', 'バカ');

		const message = createMessage('バカ');

		const result = await badWords.filterBadWords({ message });

		expect(badWords.badWordsRegex).to.be.null;
		expect(result.msg).to.be.equal('バカ');
	});

	it('should ignore empty custom bad word entries', async () => {
		const badWords = new BeforeSaveBadWords();
		await badWords.configure(',バカ, ,,');

		const result = await badWords.filterBadWords({ message: createMessage('hello バカ') });

		expect(result.msg).to.be.equal('hello **');

		await badWords.configure(' , ,');

		expect(badWords.badWordsRegex).to.be.null;
	});
});
