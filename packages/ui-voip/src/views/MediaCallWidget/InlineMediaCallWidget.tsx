import MediaCallViewProvider from '../../providers/MediaCallViewProvider';
import InlineMediaCallWidgetContent from './InlineMediaCallWidgetContent';

const InlineMediaCallWidget = () => (
	<MediaCallViewProvider>
		<InlineMediaCallWidgetContent />
	</MediaCallViewProvider>
);

export default InlineMediaCallWidget;
