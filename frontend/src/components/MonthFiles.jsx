import React, { useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2, Upload, XCircle } from 'lucide-react';
import { formatBytes, formatWhen, monthName } from '../utils/monthlyBatchSteps';
import { fileCheckText, storageNote } from '../utils/monthFiles';

// The live page's Upload files button and the list under it (backend/routers/monthly_batch.py, 2026-11-30): any number of uploads, one file or
// several each time; each file is checked when it arrives and kept beside the others; a file with the same name replaces the one there.
const MonthFiles = ({ monthFiles, disabled, onUpload, onRemove, rejected = [] }) => {
  const input = useRef(null);
  if (!monthFiles) return null;
  const label = monthName(monthFiles.month);
  const note = storageNote(monthFiles);
  return (
    <div className="mb-month-files">
      {monthFiles.upload_note && (
        <p className="ui-note is-info" role="note"><Info size={16} aria-hidden="true" /><span>{monthFiles.upload_note}</span></p>
      )}
      {note && (
        <p className="ui-note is-warning" role="note"><AlertTriangle size={16} aria-hidden="true" /><span>{note}</span></p>
      )}
      <div className="mb-upload-row">
        <input
          ref={input}
          type="file"
          multiple
          accept=".xlsx,.xls,.csv"
          aria-label={`Files for ${label}`}
          style={{ display: 'none' }}
          onChange={(e) => { const picked = Array.from(e.target.files || []); e.target.value = ''; if (picked.length) onUpload(picked); }}
        />
        <button type="button" className="btn btn-secondary mb-step-action" disabled={disabled} onClick={() => input.current.click()}>
          <Upload size={15} aria-hidden="true" /> Upload files
        </button>
        <span className="mb-small">.xlsx, .xls or .csv, up to 100 MB each. One file or several at a time, as often as needed. A file with the same name replaces the one already there.</span>
      </div>
      {rejected.map((r) => (
        <div className="mb-file-refusal" role="alert" key={`${r.name}-${r.message}`}>
          <XCircle size={16} aria-hidden="true" />
          <span><strong>{r.name} was not accepted.</strong> {r.message}</span>
        </div>
      ))}
      <div className="mb-table-wrap">
        <table className="mb-table">
          <caption className="visually-hidden">Files uploaded for {label}</caption>
          <thead><tr><th scope="col">File</th><th scope="col">Uploaded</th><th scope="col">Check</th><th scope="col"><span className="visually-hidden">Remove</span></th></tr></thead>
          <tbody>
            {monthFiles.files.length === 0 && (
              <tr><td colSpan={4} className="mb-small">No file uploaded for {label} yet.</td></tr>
            )}
            {monthFiles.files.map((f) => {
              const check = fileCheckText(f.check);
              return (
                <tr key={f.id}>
                  <th scope="row">{f.name}{formatBytes(f.bytes) && <span className="mb-file-size"> · {formatBytes(f.bytes)}</span>}</th>
                  <td>{formatWhen(f.uploaded_at) || 'Unknown'}{f.uploaded_by && <span className="mb-small"> by {f.uploaded_by}</span>}</td>
                  <td>
                    <span className={`badge ${check.ok ? 'badge-success' : 'badge-critical'}`}>{check.ok ? 'Passed' : 'Not usable'}</span>
                    {' '}<span className="mb-small">{check.text}</span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={() => onRemove(f)} aria-label={`Remove ${f.name}`}>
                      <Trash2 size={14} aria-hidden="true" /> Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {monthFiles.missing.length > 0 ? (
        <p className="mb-small mb-missing" role="status">
          <XCircle size={14} aria-hidden="true" /> Still missing for {label}: {monthFiles.missing.join(', ')}.
        </p>
      ) : (
        <p className="mb-done"><CheckCircle2 size={16} aria-hidden="true" /> Every required file for {label} is uploaded ({monthFiles.uploaded} of {monthFiles.total}).</p>
      )}
    </div>
  );
};

export default MonthFiles;
