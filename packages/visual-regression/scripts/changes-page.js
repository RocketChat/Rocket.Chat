import fs from 'fs';

const styles = `
	:root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
	body { margin: 0 auto; padding: 24px; }
	h2 { margin-block: 40px 16px; }
	article { border-block-start: 1px solid #8888; padding-block: 16px; }
	h3 { margin: 0; }
	.screenshots { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 16px; }
	article:has(:checked) .screenshots { grid-template-columns: max-content; overflow-x: auto; }
	figure { margin: 0; }
	img { border: 1px solid #8888; box-sizing: border-box; max-width: 100%; }
	article:has(:checked) img { box-sizing: content-box; max-width: none; }
`;

const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const renderScreenshot = ({ label, file }) => `
		<figure>
			<figcaption>${escapeHtml(label)}</figcaption>
			<img alt="${escapeHtml(label)}" src="data:image/png;base64,${fs.readFileSync(file, 'base64')}">
		</figure>`;

const renderStory = ({ title, screenshots }) => `
	<article>
		<h3>${escapeHtml(title)}</h3>
		<label><input type="checkbox"> Actual size</label>
		<div class="screenshots">${screenshots.map(renderScreenshot).join('')}
		</div>
	</article>`;

const renderSection = ({ heading, stories }) => `
	<h2>${escapeHtml(heading)} (${stories.length})</h2>${stories.map(renderStory).join('')}`;

/**
 * Writes a page that shows the screenshots of each story. It is a single file with no scripts, so that it opens from
 * anywhere, including places that serve one file at a time.
 */
export function writeChangesPage(file, sections) {
	fs.writeFileSync(
		file,
		`<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width">
	<title>Visual changes</title>
	<style>${styles}</style>
</head>
<body>
	<h1>Visual changes</h1>${sections
		.filter(({ stories }) => stories.length > 0)
		.map(renderSection)
		.join('')}
</body>
</html>
`,
	);
}
