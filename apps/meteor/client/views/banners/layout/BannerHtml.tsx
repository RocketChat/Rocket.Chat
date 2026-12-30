export type BannerHtmlProps = {
	html: string;
};

/**
 * Renders a banner's HTML content, which the caller must already have sanitized.
 */
const BannerHtml = ({ html }: BannerHtmlProps) => <div dangerouslySetInnerHTML={{ __html: html }} />;

export default BannerHtml;
