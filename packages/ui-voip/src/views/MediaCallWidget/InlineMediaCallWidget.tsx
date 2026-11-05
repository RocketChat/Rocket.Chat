import MediaCallViewProvider from '../../providers/MediaCallViewProvider.js';
import InlineMediaCallWidgetContent from './InlineMediaCallWidgetContent.js';

const InlineMediaCallWidget = () => (
	<MediaCallViewProvider>
		<InlineMediaCallWidgetContent />
	</MediaCallViewProvider>
);

export default InlineMediaCallWidget;
