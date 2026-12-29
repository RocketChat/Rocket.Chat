import { CodeSnippet, Text } from '@rocket.chat/fuselage';
import { useClipboard } from '@rocket.chat/fuselage-hooks';
import { Page, PageHeader, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useAbsoluteUrl, useSetting } from '@rocket.chat/ui-contexts';
import { Trans, useTranslation } from 'react-i18next';

import ContentColumn from '../../../components/ContentColumn';

const Installation = () => {
	const { t } = useTranslation();
	const siteUrl = useSetting('Site_Url', useAbsoluteUrl()('')).replace(/\/$/, '');

	const installString = `<!-- Start of Rocket.Chat Livechat Script -->
	<script type="text/javascript">
	(function(w, d, s, u) {
		w.RocketChat = function(c) { w.RocketChat._.push(c) }; w.RocketChat._ = []; w.RocketChat.url = u;
		var h = d.getElementsByTagName(s)[0], j = d.createElement(s);
		j.async = true; j.src = '${siteUrl}/livechat/rocketchat-livechat.min.js?_=201903270000';
		h.parentNode.insertBefore(j, h);
	})(window, document, 'script', '${siteUrl}/livechat');
	</script>`;

	const { copy, hasCopied } = useClipboard(installString);

	return (
		<Page>
			<PageHeader title={t('Installation')} />
			<PageScrollableContentWithShadow>
				<ContentColumn>
					<Text is='p' fontScale='p2'>
						<Trans
							i18nKey='To_install_RocketChat_Livechat_in_your_website_copy_paste_this_code_above_the_last_body_tag_on_your_site'
							values={{ bodyTag: '</body>' }}
							components={{ bold: <Text is='strong' fontScale='p2b' /> }}
						/>
					</Text>
					<CodeSnippet buttonText={hasCopied ? t('Copied') : t('Copy')} buttonDisabled={hasCopied} onClick={() => copy()}>
						{installString}
					</CodeSnippet>
				</ContentColumn>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default Installation;
