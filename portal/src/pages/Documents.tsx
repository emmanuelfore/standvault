import { useEffect, useState } from 'react';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { resolveProofUrl } from '../lib/proofUrl';
import { EmptyState, ScreenHeader, Spinner } from '../components/MobileUI';

const Documents = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        const response = await api.get(`/buyers/${buyerId}/documents`);
        setDocs(Array.isArray(response.data) ? response.data : []);
        setError('');
      } catch (err: any) {
        setError(err.response?.data?.error || err.message || 'Unable to load documents.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [buyerId]);

  return (
    <div className="min-h-screen bg-[#111827] pb-6">
      <ScreenHeader
        title="Legal Documents"
        back
        action={<ShieldCheck size={20} className="text-emerald-400" />}
      />

      <div className="mx-6 mt-2 flex items-center gap-2.5 rounded-2xl border border-emerald-500/10 bg-emerald-500/[0.05] p-3.5">
        <ShieldCheck size={14} className="shrink-0 text-emerald-400" />
        <p className="text-xs font-bold text-emerald-400">Your documents are securely encrypted and protected.</p>
      </div>

      {loading ? (
        <Spinner label="Loading documents..." />
      ) : error ? (
        <p className="px-6 py-10 text-center text-sm text-red-300">{error}</p>
      ) : docs.length === 0 ? (
        <EmptyState
          title="No Documents Yet"
          text="Official agreements and certificates will appear here once issued."
        />
      ) : (
        <div className="px-6 pt-8">
          {docs.map((doc) => {
            const versions = Array.isArray(doc.versions) ? [...doc.versions] : [];
            versions.sort((a, b) => Number(b?.version_number || 0) - Number(a?.version_number || 0));
            const latest = versions[0];
            const url = latest?.file_url ? resolveProofUrl(latest.file_url) : '';
            const content = (
              <>
                <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[18px] bg-teal-900/20">
                  <FileText size={24} className="text-teal-600" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-extrabold text-white">{doc.title || 'Untitled document'}</span>
                  <span className="mt-1 block text-[11px] font-bold tracking-wide text-slate-500">
                    {String(doc.document_type || 'document').replaceAll('_', ' ').toUpperCase()} · V{latest?.version_number || 1}
                  </span>
                </span>
                <Download size={20} className="shrink-0 text-slate-600" />
              </>
            );

            return url ? (
              <a
                key={doc.id}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="mb-4 flex items-center gap-[18px] rounded-3xl border border-white/5 bg-white/[0.02] p-5"
              >
                {content}
              </a>
            ) : (
              <div key={doc.id} className="mb-4 flex items-center gap-[18px] rounded-3xl border border-white/5 bg-white/[0.02] p-5">
                {content}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Documents;
