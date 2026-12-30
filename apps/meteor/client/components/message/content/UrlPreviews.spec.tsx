import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { RoomManager } from '../../../lib/RoomManager';
import UrlPreviews from './UrlPreviews';

type Url = Required<IMessage>['urls'][0];

const url = 'https://example.com/page';

const renderPreviews = (urls: Partial<Url>[]) =>
	render(<UrlPreviews mid='mid' urls={urls.map((preview) => ({ url, ...preview }) as Url)} />, {
		wrapper: mockAppRoot().build(),
	});

describe('UrlPreviews', () => {
	it('should show nothing for a URL with no metadata and no headers', () => {
		const { container } = renderPreviews([{}]);

		expect(container).toBeEmptyDOMElement();
	});

	it('should show the page title from the metadata', () => {
		renderPreviews([{ meta: { pageTitle: 'Page title' } }]);

		expect(screen.getByText('Page title')).toBeInTheDocument();
	});

	it.each([
		['Open Graph over Twitter', { ogTitle: 'Open Graph', twitterTitle: 'Twitter', pageTitle: 'Page' }, 'Open Graph'],
		['Twitter over the page title', { twitterTitle: 'Twitter', pageTitle: 'Page' }, 'Twitter'],
		['the title meta tag over the page title', { title: 'Meta', pageTitle: 'Page' }, 'Meta'],
		['oEmbed when it is the only title', { oembedTitle: 'oEmbed' }, 'oEmbed'],
	])('should prefer %s', (_order, meta, title) => {
		renderPreviews([{ meta }]);

		expect(screen.getByText(title)).toBeInTheDocument();
	});

	it('should link the title to the oEmbed URL over the page URL', () => {
		renderPreviews([{ meta: { ogTitle: 'Page title', oembedUrl: 'https://example.com/embed' } }]);

		expect(screen.getByRole('link', { name: 'Page title' })).toHaveAttribute('href', 'https://example.com/embed');
	});

	it.each([['twitterImage'], ['msapplicationTileImage'], ['oembedThumbnailUrl']])('should use %s as the cover image', (key) => {
		const { container } = renderPreviews([{ meta: { pageTitle: 'Page title', [key]: 'https://cdn.example/cover.png' } }]);

		expect(container.innerHTML).toContain('https://cdn.example/cover.png');
	});

	it('should prefer the Open Graph image', () => {
		const { container } = renderPreviews([
			{ meta: { pageTitle: 'Page title', ogImage: 'https://cdn.example/og.png', twitterImage: 'https://cdn.example/twitter.png' } },
		]);

		expect(container.innerHTML).toContain('https://cdn.example/og.png');
		expect(container.innerHTML).not.toContain('https://cdn.example/twitter.png');
	});

	it('should show the embedded content of a rich preview', () => {
		renderPreviews([{ meta: { pageTitle: 'Page title', oembedType: 'rich', oembedHtml: '<p>Embedded content</p>' } }]);

		expect(screen.getByText('Embedded content')).toBeInTheDocument();
	});

	it('should remove scripts from the embedded content and keep the frame', () => {
		const { container } = renderPreviews([
			{
				meta: {
					pageTitle: 'Page title',
					oembedType: 'video',
					oembedHtml:
						'<iframe title="Video preview" src="https://video.example/1"></iframe><script>alert(1)</script><img src=x onerror="alert(1)">',
				},
			},
		]);

		expect(screen.getByTitle('Video preview')).toHaveAttribute('src', 'https://video.example/1');
		expect(container.innerHTML).not.toContain('<script');
		expect(container.innerHTML).not.toContain('onerror');
	});

	it('should prefer the Open Graph type over the oEmbed type', () => {
		renderPreviews([{ meta: { pageTitle: 'Page title', ogType: 'article', oembedType: 'rich', oembedHtml: '<p>Embedded content</p>' } }]);

		expect(screen.queryByText('Embedded content')).not.toBeInTheDocument();
	});

	it('should show the description', () => {
		renderPreviews([{ meta: { ogDescription: 'Page description' } }]);

		expect(screen.getByText('Page description')).toBeInTheDocument();
	});

	it('should link the site name to the site', () => {
		renderPreviews([{ meta: { ogSiteName: 'Example', ogUrl: 'https://example.com' } }]);

		expect(screen.getByRole('link', { name: 'Example' })).toHaveAttribute('href', 'https://example.com');
	});

	it('should link the author name to the author', () => {
		renderPreviews([{ meta: { oembedAuthorName: 'Author', oembedAuthorUrl: 'https://example.com/author' } }]);

		expect(screen.getByRole('link', { name: 'Author' })).toHaveAttribute('href', 'https://example.com/author');
	});

	it.each([
		['a site name with no site URL', { ogSiteName: 'Example' }],
		['a site URL with no site name', { ogUrl: 'https://example.com' }],
		['an author name with no author URL', { oembedAuthorName: 'Author' }],
		['an author URL with no author name', { oembedAuthorUrl: 'https://example.com/author' }],
	])('should show nothing for metadata with only %s', (_case, meta) => {
		const { container } = renderPreviews([{ meta }]);

		expect(container).toBeEmptyDOMElement();
	});

	it('should show an image preview for image content', () => {
		renderPreviews([{ headers: { contentType: 'image/png' } }]);
		expect(screen.getByAltText('')).toBeInTheDocument();
	});

	it('should show audio controls for audio content', () => {
		renderPreviews([{ headers: { contentType: 'audio/mpeg' } }]);
		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
	});

	it('should show a video preview for video content', () => {
		renderPreviews([{ headers: { contentType: 'video/mp4' } }]);
		expect(screen.getByText("Your browser doesn't support the video element.", { selector: 'video' })).toBeInTheDocument();
	});

	it('should show nothing for a content type with no preview', () => {
		const { container } = renderPreviews([{ headers: { contentType: 'text/html' } }]);

		expect(container).toBeEmptyDOMElement();
	});

	it('should use the headers when the metadata has nothing to show', () => {
		renderPreviews([{ meta: { ogType: 'website' }, headers: { contentType: 'image/png' } }]);

		expect(screen.getByAltText('')).toBeInTheDocument();
	});

	it('should prefer the metadata over the headers', () => {
		renderPreviews([{ meta: { ogTitle: 'Page title' }, headers: { contentType: 'image/png' } }]);

		expect(screen.getByText('Page title')).toBeInTheDocument();
		expect(screen.queryByAltText('')).not.toBeInTheDocument();
	});

	it('should show one preview for each URL with something to show', () => {
		renderPreviews([{ meta: { ogTitle: 'First' } }, {}, { meta: { ogTitle: 'Second' } }]);

		expect(screen.getByText('First')).toBeInTheDocument();
		expect(screen.getByText('Second')).toBeInTheDocument();
	});

	describe('when the user collapses a preview', () => {
		const first = { url: 'https://example.com/1', meta: { oembedType: 'video', oembedHtml: '<p>First player</p>' } };
		const second = { url: 'https://example.com/2', meta: { oembedType: 'video', oembedHtml: '<p>Second player</p>' } };
		const image = { url: 'https://example.com/3.png', headers: { contentType: 'image/png' } };

		beforeEach(() => RoomManager.open('room'));

		afterEach(() => {
			RoomManager.back('room');
			RoomManager.close('room');
		});

		it('should keep each preview as the user left it when the message mounts again', async () => {
			const { unmount } = renderPreviews([first, second, image]);
			const [firstToggle, , imageToggle] = screen.getAllByRole('button', { name: 'Collapse' });
			await userEvent.click(firstToggle);
			await userEvent.click(imageToggle);
			unmount();
			renderPreviews([first, second, image]);

			expect(screen.queryByText('First player')).not.toBeInTheDocument();
			expect(screen.getByText('Second player')).toBeInTheDocument();
			expect(screen.queryByAltText('')).not.toBeInTheDocument();
		});

		it('should not collapse another preview when an edit removes the collapsed one', async () => {
			const { unmount } = renderPreviews([first, second]);
			await userEvent.click(screen.getAllByRole('button', { name: 'Collapse' })[0]);
			unmount();
			renderPreviews([second]);

			expect(screen.getByText('Second player')).toBeInTheDocument();
		});
	});
});
