import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import api from '../lib/api';

export default function AttachPaymentProof({ projectId, paymentId, onAttached }: {
  projectId: string;
  paymentId: string;
  onAttached: (proof: { file_url: string }) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function attach(file: File) {
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose a file under 5 MB.');
      return;
    }
    const body = new FormData();
    body.append('file', file);
    setUploading(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/payments/${paymentId}/proof`, body);
      onAttached(data);
      window.dispatchEvent(new Event('project-actions:changed'));
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Could not attach the proof. Try again.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <input
        ref={input}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.heic,.heif"
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void attach(file);
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={uploading}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-primary-300 hover:bg-primary-500/10 disabled:opacity-50"
      >
        <Upload size={14} aria-hidden="true" />
        {uploading ? 'Uploading…' : 'Upload proof'}
      </button>
      {error && <p role="alert" className="text-left text-xs text-rose-300">{error}</p>}
    </div>
  );
}
