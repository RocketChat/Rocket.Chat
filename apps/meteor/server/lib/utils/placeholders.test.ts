import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

const settingValues: Record<string, string> = { Site_Name: 'Rocket $$ Team', Site_Url: 'https://chat.example.com/$&' };

let placeholders: typeof import('./placeholders').placeholders;

describe('placeholders', () => {
	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: (id: string) => settingValues[id] } } });
		({ placeholders } = await import('./placeholders'));
	});

	after(() => mock.restoreAll());

	it('should fill the site and user placeholders', () => {
		expect(
			placeholders.replace('[Site_Name] [Site_URL] [name] [fname] [lname] [email] [unsubscribe]', {
				name: 'Ana Lee',
				email: 'ana@example.com',
				unsubscribe: 'https://chat.example.com/unsubscribe',
			}),
		).to.equal('Rocket $$ Team https://chat.example.com/$& Ana Lee Ana Lee ana@example.com https://chat.example.com/unsubscribe');
	});

	// `$$`, `$&`, `$'` and `` $` `` are special in String.prototype.replace replacements.
	it('should keep `$` sequences in the values unchanged', () => {
		const name = "Pay$$Day Ca$&h $` $'";

		expect(placeholders.replace('<p>Hi [name]!</p>', { name })).to.equal(`<p>Hi ${name}!</p>`);
	});

	it('should preserve literal dollar sequences in each mailer field', () => {
		const data = {
			name: 'Ana$$ Lee$&',
			email: 'ana$$@example.com',
			password: "pass$'word",
			reason: 'cost: $$',
			user: 'user$`',
			room: 'room$&',
			unsubscribe: 'https://chat.example.com/unsubscribe?token=$$',
		};

		expect(placeholders.replace('[fname] [lname] [email] [password] [reason] [User] [Room] [unsubscribe]', data)).to.equal(
			`Ana$$ Lee$& ${data.email} ${data.password} ${data.reason} ${data.user} ${data.room} ${data.unsubscribe}`,
		);
	});
});
