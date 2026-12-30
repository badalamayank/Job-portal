import { useRef } from 'react';
import { api } from '../../api/client';
import { useAction } from '../../api/hooks';
import type { Resume } from '../../api/types';
import { Failure } from '../../ui/states';
import { useToast } from '../../ui/Toasts';

export function ResumeUpload() {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const upload = useAction((file: File) => {
    const body = new FormData();
    body.append('file', file);
    return api.post<Resume>('/resumes', body);
  }, [['resumes']]);
  return (
    <div className="upload">
      <input ref={input} type="file" accept=".pdf,.docx" className="visually-hidden" tabIndex={-1} aria-label="Resume file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // Lets the same file be chosen again after an error.
          if (file) upload.mutate(file, { onSuccess: () => toast('Resume uploaded') });
        }} />
      <button type="button" className="button button-quiet" disabled={upload.isPending} onClick={() => input.current?.click()}>
        {upload.isPending ? 'Uploading' : 'Upload resume'}
      </button>
      <span className="hint">PDF or Word (.docx), up to 5 MB</span>
      {upload.error && <Failure error={upload.error} />}
    </div>
  );
}
