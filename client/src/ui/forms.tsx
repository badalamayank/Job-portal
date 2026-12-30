import { useId, useState, type ReactNode } from 'react';
import { useForm, type FieldValues, type Path, type UseFormProps } from 'react-hook-form';
import { ApiError } from '../api/client';

interface ControlProps { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }

/** Label, hint and error, wired to the control for screen readers. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: ControlProps) => ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': described || undefined })}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/** React Hook Form plus the API's validation errors, shown beside the fields they belong to. */
export function useApiForm<T extends FieldValues>(options: UseFormProps<T>, save: (values: T) => Promise<unknown>) {
  const form = useForm<T>(options);
  const [failure, setFailure] = useState<Error>();
  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(undefined);
    try {
      await save(values as T);
    } catch (error) {
      const details = error instanceof ApiError ? error.details : [];
      const known = details.filter((d) => d.field.split('.')[0]! in form.getValues());
      known.forEach((d, i) => form.setError(d.field.split('.')[0] as Path<T>, { message: d.message }, { shouldFocus: i === 0 }));
      if (!known.length) setFailure(error as Error);
    }
  });
  const errorFor = (name: keyof T) => form.formState.errors[name]?.message as string | undefined;
  return { ...form, onSubmit, failure, errorFor, saving: form.formState.isSubmitting };
}
