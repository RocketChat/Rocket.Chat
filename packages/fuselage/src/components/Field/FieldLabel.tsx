import WithErrorWrapper from '../../helpers/WithErrorWrapper.js';
import type { LabelProps } from '../Label/index.js';
import LabelBase from '../Label/LabelBase.js';
import { FieldContext } from './Field.js';

export type FieldLabelProps = LabelProps;

function FieldLabel(props: FieldLabelProps) {
	const component = <LabelBase {...props} field />;
	if (process.env.NODE_ENV === 'development') {
		return (
			<WithErrorWrapper context={FieldContext} parentComponent='Field' componentName={FieldLabel.name}>
				{component}
			</WithErrorWrapper>
		);
	}

	return component;
}

export default FieldLabel;
