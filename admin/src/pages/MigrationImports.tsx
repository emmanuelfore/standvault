import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  Upload
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useProject } from '../contexts/ProjectContext';

type ImportIssue = {
  level: 'error' | 'warning';
  section: 'stands' | 'purchasers' | 'ledger';
  row: number;
  field: string;
  message: string;
};

const MigrationImports = () => {
  const navigate = useNavigate();
  const { selectedProject, can } = useProject();
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const [masterFile, setMasterFile] = useState<File | null>(null);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [commitResult, setCommitResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [hasValidated, setHasValidated] = useState(false);
  const [sendInvites, setSendInvites] = useState(false);

  const hasFiles = !!masterFile;

  useEffect(() => {
    setReport(null);
    setHasValidated(false);
    setCommitResult(null);
    setError('');
  }, [selectedProject?.id]);

  const handleFileChange = (file?: File) => {
    if (!file) return;
    setMasterFile(file);
    setReport(null);
    setCommitResult(null);
    setError('');
    setHasValidated(false);
  };

  const handleDownloadTemplate = async () => {
    try {
      setError('');
      const response = await api.get('/migration/template', {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `migration_template_${selectedProject?.name || 'project'}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Template download failed. Please try again.');
    }
  };

  const getInviteBaseUrl = () => {
    return `${window.location.origin}/portal/set-password`;
  };

  const scrollToResults = () => {
    window.requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleValidate = async () => {
    if (!selectedProject || !masterFile) return;
    setValidating(true);
    setError('');
    setCommitResult(null);
    setHasValidated(false);
    try {
      const formData = new FormData();
      formData.append('file', masterFile);
      formData.append('project_id', selectedProject.id);

      // Browser sets the multipart boundary automatically.
      const response = await api.post('/migration/upload', formData);
      setReport(response.data);
      setHasValidated(true);
      scrollToResults();
    } catch (err: any) {
      const errReport = err.response?.data?.report || null;
      setError(err.response?.data?.error || 'Validation failed');
      setReport(errReport);
      setHasValidated(Boolean(errReport));
      scrollToResults();
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!selectedProject || !masterFile) return;
    setCommitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', masterFile);
      formData.append('project_id', selectedProject.id);
      formData.append('invite_base_url', getInviteBaseUrl());
      formData.append('send_invites', sendInvites ? 'true' : 'false');

      // Browser sets the multipart boundary automatically.
      const response = await api.post('/migration/commit-upload', formData);
      setCommitResult(response.data);
      setReport((current: any) => current || response.data);
      scrollToResults();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Import failed');
      const serverReport = err.response?.data?.report;
      if (serverReport) setReport(serverReport);
      scrollToResults();
    } finally {
      setCommitting(false);
    }
  };

  const issuesByLevel = useMemo(() => {
    const issues: ImportIssue[] = report?.issues || [];
    return {
      errors: issues.filter((issue) => issue.level === 'error'),
      warnings: issues.filter((issue) => issue.level === 'warning')
    };
  }, [report]);

  const validationErrorCount = report?.summary?.errors || 0;
  const canCommit = hasValidated && Boolean(report) && !error && validationErrorCount === 0 && !validating && !committing;

  return (
    <div className="flex flex-col gap-8">
      {(validating || committing) && (
        <div className="fixed inset-0 z-50 bg-secondary-950/70 backdrop-blur-sm flex items-center justify-center">
          <div className="glass rounded-3xl p-8 border border-white/10 flex flex-col items-center gap-4 min-w-[280px]">
            <LoaderCircle size={30} className="animate-spin text-primary-400" />
            <div className="text-center">
              <p className="font-bold text-lg">{validating ? 'Running Dry Run Validation' : 'Importing Data'}</p>
              <p className="text-secondary-400 text-sm mt-1">
                {validating ? 'Checking duplicates, allocation conflicts, and data quality.' : 'Creating stands, purchasers, ledger entries, and buyer accounts.'}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Migration Imports</h1>
          <p className="text-secondary-400 mt-1">Bring stands, purchasers, ledger history, and portal access into the selected project.</p>
        </div>
        <button
          onClick={handleDownloadTemplate}
          className="flex items-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl font-bold transition-all"
        >
          <Download size={18} />
          Download Template
        </button>
      </div>

      {!selectedProject ? (
        <div className="glass rounded-2xl p-8 border border-orange-500/20 bg-orange-500/10 text-orange-300">
          Select a project first before preparing a migration import.
        </div>
      ) : !can('migration:manage') ? (
        <div className="glass rounded-2xl p-8 border border-white/10 text-secondary-300">
          <p className="font-bold text-white">Restricted access</p>
          <p className="text-sm text-secondary-400 mt-1">
            Only Project Owners and System Administrators can run migration imports for this project.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6">
            <div className="glass rounded-2xl p-6 border border-white/10 flex flex-col gap-4 hover:border-primary-500/40 transition-all group">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary-600/15 text-primary-400 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                  <FileSpreadsheet size={24} />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold">Master Migration Excel File</h3>
                  <p className="text-secondary-400 mt-1 leading-relaxed">
                    Upload the comprehensive Excel template containing all three sheets: 
                    <span className="text-white mx-1 font-semibold">stands</span>, 
                    <span className="text-white mx-1 font-semibold">purchasers</span>, and 
                    <span className="text-white mx-1 font-semibold">ledger</span> history.
                  </p>
                  <p className="text-xs text-amber-300/90 mt-2">
                    Tip: In the <span className="font-bold">ledger</span> sheet, only include historical <span className="font-bold">PAYMENT</span> rows (and any extra fees/penalties) — do not add the stand purchase price as a FEE row, since StandVault records it automatically.
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendInvites}
                  onChange={(e) => setSendInvites(e.target.checked)}
                  className="size-4 accent-primary-600"
                />
                <span className="text-secondary-200">
                  Send portal invitation emails immediately after import{' '}
                  <span className="text-secondary-500">(leave unchecked to review or restrict unpaid buyers first)</span>
                </span>
              </label>
              
              <div 
                onClick={() => document.getElementById('master-upload')?.click()}
                onDrop={(event) => {
                  event.preventDefault();
                  handleFileChange(event.dataTransfer.files?.[0]);
                }}
                onDragOver={(event) => event.preventDefault()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    document.getElementById('master-upload')?.click();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="Upload migration Excel file"
                className="mt-2 cursor-pointer rounded-2xl border-2 border-dashed border-white/10 bg-secondary-950/40 p-12 text-center hover:border-primary-500/40 hover:bg-primary-500/5 transition-all focus:outline-none focus:border-primary-500/60"
              >
                <div className="flex flex-col items-center gap-3">
                  <Upload className="text-secondary-500 group-hover:text-primary-400 transition-colors" size={32} />
                  <div className="text-secondary-300">
                    {masterFile ? (
                      <span className="text-primary-400 font-bold">{masterFile.name}</span>
                    ) : (
                      <span>Click or drag to upload the <span className="font-bold">.xlsx</span> migration file</span>
                    )}
                  </div>
                  <p className="text-xs text-secondary-500 italic">Excel Workbooks only (*.xlsx)</p>
                </div>
              </div>

              <input
                id="master-upload"
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(event) => {
                  handleFileChange(event.target.files?.[0]);
                  // Reset so re-selecting the same file still fires onChange.
                  event.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="glass rounded-2xl p-5 border border-white/10 flex flex-col gap-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.24em] text-secondary-500">Portal Accounts</p>
              <p className="text-sm text-secondary-400 mt-1">Purchaser user accounts and invitation emails are created automatically when the import is committed.</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleValidate}
                disabled={!selectedProject || !hasFiles || validating}
                className="flex items-center gap-2 px-5 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl font-bold transition-all disabled:opacity-50"
              >
                <Upload size={18} />
                {validating ? 'Validating...' : 'Dry Run Validation'}
              </button>
              {hasValidated && (
                <button
                  onClick={handleCommit}
                  disabled={!canCommit}
                  className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 rounded-xl font-bold transition-all text-white shadow-lg shadow-primary-600/20 disabled:opacity-50"
                >
                  <CheckCircle2 size={18} />
                  {committing ? 'Importing...' : 'Commit Import'}
                </button>
              )}
            </div>

            {hasValidated && Boolean(report) && (
              <div className={`rounded-2xl px-4 py-3 text-sm border ${!error && validationErrorCount === 0 ? 'border-green-500/20 bg-green-500/10 text-green-300' : 'border-orange-500/20 bg-orange-500/10 text-orange-200'}`}>
                {!error && validationErrorCount === 0
                  ? 'Dry run passed. Your data is clean and ready to import.'
                  : `Dry run found ${validationErrorCount} validation error${validationErrorCount === 1 ? '' : 's'}. Fix them before committing.`}
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-red-300 flex items-center gap-3">
                <AlertCircle size={18} />
                {error}
              </div>
            )}
          </div>

          {(report || commitResult) && (
            <div ref={resultsRef} className="flex flex-col gap-6">
              {report && (
                <>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Stands</p>
                  <p className="text-2xl font-bold mt-2">{report.summary?.stands || 0}</p>
                </div>
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Purchasers</p>
                  <p className="text-2xl font-bold mt-2">{report.summary?.purchasers || 0}</p>
                </div>
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Ledger</p>
                  <p className="text-2xl font-bold mt-2">{report.summary?.ledgerEntries || 0}</p>
                </div>
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Errors</p>
                  <p className="text-2xl font-bold mt-2 text-red-400">{report.summary?.errors || 0}</p>
                </div>
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Warnings</p>
                  <p className="text-2xl font-bold mt-2 text-orange-300">{report.summary?.warnings || 0}</p>
                </div>
                <div className="glass rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Payments Total</p>
                  <p className="text-2xl font-bold mt-2">${Number(report.summary?.paymentsTotal || 0).toLocaleString()}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="glass rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-white/10 bg-white/5">
                    <h3 className="font-bold">Validation Errors</h3>
                  </div>
                  <div className="max-h-[360px] overflow-auto">
                    {issuesByLevel.errors.length === 0 ? (
                      <div className="p-6 text-secondary-400">No blocking errors found.</div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-[0.22em] text-secondary-500 border-b border-white/10">
                            <th className="px-4 py-3">Section</th>
                            <th className="px-4 py-3">Row</th>
                            <th className="px-4 py-3">Field</th>
                            <th className="px-4 py-3">Message</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {issuesByLevel.errors.map((issue, index) => (
                            <tr key={`${issue.section}-${issue.row}-${issue.field}-${index}`}>
                              <td className="px-4 py-3 capitalize">{issue.section}</td>
                              <td className="px-4 py-3">{issue.row || '-'}</td>
                              <td className="px-4 py-3">{issue.field}</td>
                              <td className="px-4 py-3 text-red-300">{issue.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                <div className="glass rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-white/10 bg-white/5">
                    <h3 className="font-bold">Warnings</h3>
                  </div>
                  <div className="max-h-[360px] overflow-auto">
                    {issuesByLevel.warnings.length === 0 ? (
                      <div className="p-6 text-secondary-400">No warnings found.</div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-[0.22em] text-secondary-500 border-b border-white/10">
                            <th className="px-4 py-3">Section</th>
                            <th className="px-4 py-3">Row</th>
                            <th className="px-4 py-3">Field</th>
                            <th className="px-4 py-3">Message</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {issuesByLevel.warnings.map((issue, index) => (
                            <tr key={`${issue.section}-${issue.row}-${issue.field}-${index}`}>
                              <td className="px-4 py-3 capitalize">{issue.section}</td>
                              <td className="px-4 py-3">{issue.row || '-'}</td>
                              <td className="px-4 py-3">{issue.field}</td>
                              <td className="px-4 py-3 text-orange-200">{issue.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {(['stands', 'purchasers', 'ledger'] as const).map((section) => (
                  <div key={section} className="glass rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-white/10 bg-white/5">
                      <h3 className="font-bold capitalize">{section} Preview</h3>
                    </div>
                    <pre className="p-6 text-xs text-secondary-300 overflow-auto whitespace-pre-wrap">
                      {JSON.stringify(report.preview?.[section] || [], null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
                </>
              )}

              {commitResult && (
                <div className="glass rounded-2xl overflow-hidden border border-green-500/20">
              <div className="px-6 py-4 border-b border-white/10 bg-green-500/10 flex items-center gap-3 text-green-300">
                <CheckCircle2 size={18} />
                Import completed successfully
              </div>
              <div className="p-6 grid grid-cols-1 md:grid-cols-5 gap-4">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Stands Created</p>
                  <p className="text-2xl font-bold mt-2">{commitResult.results?.standsCreated || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Stands Updated</p>
                  <p className="text-2xl font-bold mt-2">{commitResult.results?.standsUpdated || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Purchasers Created</p>
                  <p className="text-2xl font-bold mt-2">{commitResult.results?.purchasersCreated || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Purchasers Updated</p>
                  <p className="text-2xl font-bold mt-2">{commitResult.results?.purchasersUpdated || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Ledger Imported</p>
                  <p className="text-2xl font-bold mt-2">{commitResult.results?.ledgerImported || 0}</p>
                </div>
              </div>

              <div className="border-t border-white/10 px-6 py-5 bg-white/5">
                <div className="mb-4 rounded-2xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-green-300 text-sm">
                  Import outcome: {commitResult.results?.standsCreated || 0} stands created, {commitResult.results?.purchasersCreated || 0} purchasers created, {commitResult.results?.ledgerImported || 0} ledger entries imported, and buyer access emails processed automatically.
                </div>
                <h3 className="font-bold">Portal Invitation Status</h3>
                <p className="text-secondary-400 text-sm mt-1">Supabase invitation emails are issued automatically for imported purchasers who are new to authentication.</p>
                <div className="mt-4 flex flex-col gap-3">
                  {(commitResult.invitation_links || []).length === 0 ? (
                    <div className="text-secondary-400 text-sm">No invitation records were generated for this import.</div>
                  ) : (
                    (commitResult.invitation_links || []).map((invite: { buyer_id: string; email: string; supabase_user_id: string | null; invite_sent: boolean }) => (
                      <div key={invite.email} className="rounded-2xl border border-white/10 bg-secondary-950/40 px-4 py-4 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold">{invite.email}</p>
                            <p className="text-xs text-secondary-400 mt-1">
                              {invite.invite_sent ? 'Invitation email sent by Supabase.' : 'User already exists in Supabase Auth.'}
                            </p>
                          </div>
                          <div className="shrink-0 flex items-center gap-2">
                            <button
                              onClick={() => navigate(`/buyers/${invite.buyer_id}`)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-bold"
                            >
                              Open Purchaser
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default MigrationImports;
