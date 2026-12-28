import type { ReactNode } from 'react';
import type { DefaultValues, FieldValues } from 'react-hook-form';
import { FormProvider, useForm } from 'react-hook-form';

type FormRootProps<TValues extends FieldValues> = {
	defaultValues: DefaultValues<TValues>;
	children: ReactNode;
};

const FormRoot = <TValues extends FieldValues>({ defaultValues, children }: FormRootProps<TValues>) => {
	const methods = useForm<TValues>({ defaultValues });

	return <FormProvider {...methods}>{children}</FormProvider>;
};

export default FormRoot;
