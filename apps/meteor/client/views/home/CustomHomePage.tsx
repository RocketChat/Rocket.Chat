import { Page, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';

import CustomContentCard from './cards/CustomContentCard';
import HomePageHeader from './HomePageHeader';

const CustomHomePage = () => {
	return (
		<Page color='default' background='tint'>
			<HomePageHeader />
			<PageScrollableContentWithShadow>
				<CustomContentCard />
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default CustomHomePage;
