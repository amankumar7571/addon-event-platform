import { useState } from 'react';
import { publicApi } from '../lib/api.js';

export const FIELD_TYPES = [
  { value: 'short_text', label: 'Short text' },
  { value: 'long_text', label: 'Long text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'number', label: 'Number' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'radio', label: 'Multiple choice (radio)' },
  { value: 'checkbox', label: 'Checkboxes' },
  { value: 'date', label: 'Date' },
  { value: 'file', label: 'File upload' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Client-side validation mirroring the server rules in server/src/routes/public.js.
export function validateFormValues(fields, values) {
  const errors = {};
  for (const f of fields || []) {
    const v = values[f.key];
    const val = f.validation || {};
    const isEmpty =
      v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (f.required && isEmpty) {
      errors[f.key] = `${f.label} is required.`;
      continue;
    }
    if (isEmpty) continue;
    if (f.type === 'email' && !EMAIL_RE.test(String(v))) {
      errors[f.key] = `${f.label} must be a valid email address.`;
    } else if (f.type === 'phone') {
      const digits = String(v).replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        errors[f.key] = `${f.label} must be a valid phone number.`;
      }
    } else if (f.type === 'number') {
      const n = Number(v);
      if (Number.isNaN(n)) errors[f.key] = `${f.label} must be a number.`;
      else if (val.min !== undefined && val.min !== '' && n < Number(val.min))
        errors[f.key] = `${f.label} must be at least ${val.min}.`;
      else if (val.max !== undefined && val.max !== '' && n > Number(val.max))
        errors[f.key] = `${f.label} must be at most ${val.max}.`;
    }
    if ((f.type === 'short_text' || f.type === 'long_text') && typeof v === 'string') {
      if (val.minLength && v.length < Number(val.minLength))
        errors[f.key] = `${f.label} must be at least ${val.minLength} characters.`;
      else if (val.maxLength && v.length > Number(val.maxLength))
        errors[f.key] = `${f.label} must be at most ${val.maxLength} characters.`;
    }
    if (val.pattern) {
      try {
        if (!new RegExp(val.pattern).test(String(v))) {
          errors[f.key] = `${f.label} is not in the required format.`;
        }
      } catch {
        /* ignore a bad pattern */
      }
    }
    if (f.type === 'file' && v && typeof v === 'object') {
      if (val.allowedFileTypes) {
        const allowed = val.allowedFileTypes.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        const ext = ('.' + (v.name || '').split('.').pop()).toLowerCase();
        if (allowed.length && !allowed.includes(ext)) {
          errors[f.key] = `${f.label} must be one of: ${allowed.join(', ')}.`;
        }
      }
    }
  }
  return errors;
}

// Renders every field type. File fields upload through the public upload
// endpoint and store {url, name} in values.
export default function DynamicForm({ fields = [], values, onChange, slug, disabled = false, errors = {}, uploadingKey, onUploading }) {
  const [uploadError, setUploadError] = useState({});

  const set = (key, val) => onChange({ ...values, [key]: val });

  async function handleFile(field, file) {
    if (!file) return;
    const val = field.validation || {};
    if (val.maxFileSizeMB && file.size > Number(val.maxFileSizeMB) * 1024 * 1024) {
      setUploadError((e) => ({ ...e, [field.key]: `File must be smaller than ${val.maxFileSizeMB} MB.` }));
      return;
    }
    if (val.allowedFileTypes) {
      const allowed = val.allowedFileTypes.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const ext = '.' + file.name.split('.').pop().toLowerCase();
      if (allowed.length && !allowed.includes(ext)) {
        setUploadError((e) => ({ ...e, [field.key]: `Allowed types: ${allowed.join(', ')}.` }));
        return;
      }
    }
    setUploadError((e) => ({ ...e, [field.key]: '' }));
    if (onUploading) onUploading(field.key, true);
    try {
      const res = await publicApi.uploadFieldFile(slug, file, field.key);
      set(field.key, { url: res.url, name: res.name });
    } catch (err) {
      setUploadError((e) => ({ ...e, [field.key]: err.message }));
    } finally {
      if (onUploading) onUploading(field.key, false);
    }
  }

  const sorted = [...fields].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <div>
      {sorted.map((f) => {
        const err = errors[f.key] || uploadError[f.key];
        const common = { id: `ff-${f.key}`, disabled };
        const val = values[f.key] ?? '';
        return (
          <div className="field" key={f.key}>
            <label htmlFor={common.id}>
              {f.label} {f.required && <span className="req">*</span>}
            </label>
            {f.type === 'short_text' && (
              <input type="text" {...common} value={val} placeholder={f.placeholder || ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.type === 'long_text' && (
              <textarea {...common} value={val} placeholder={f.placeholder || ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.type === 'email' && (
              <input type="email" {...common} value={val} placeholder={f.placeholder || ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.type === 'phone' && (
              <input type="tel" {...common} value={val} placeholder={f.placeholder || ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.type === 'number' && (
              <input
                type="number"
                {...common}
                value={val}
                placeholder={f.placeholder || ''}
                min={f.validation?.min ?? undefined}
                max={f.validation?.max ?? undefined}
                onChange={(e) => set(f.key, e.target.value)}
              />
            )}
            {f.type === 'date' && (
              <input type="date" {...common} value={val} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.type === 'dropdown' && (
              <select {...common} value={val} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">Select…</option>
                {(f.options || []).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            )}
            {f.type === 'radio' && (
              <div className="radio-group" role="radiogroup" aria-label={f.label}>
                {(f.options || []).map((o) => (
                  <label key={o}>
                    <input
                      type="radio"
                      name={`ff-${f.key}`}
                      value={o}
                      checked={val === o}
                      disabled={disabled}
                      onChange={() => set(f.key, o)}
                    />
                    {o}
                  </label>
                ))}
              </div>
            )}
            {f.type === 'checkbox' && (
              <div className="check-group">
                {(f.options || []).map((o) => {
                  const arr = Array.isArray(val) ? val : [];
                  return (
                    <label key={o}>
                      <input
                        type="checkbox"
                        checked={arr.includes(o)}
                        disabled={disabled}
                        onChange={(e) => {
                          const next = e.target.checked ? [...arr, o] : arr.filter((x) => x !== o);
                          set(f.key, next);
                        }}
                      />
                      {o}
                    </label>
                  );
                })}
              </div>
            )}
            {f.type === 'file' && (
              <div>
                <input
                  type="file"
                  id={common.id}
                  disabled={disabled || uploadingKey === f.key}
                  onChange={(e) => handleFile(f, e.target.files?.[0])}
                />
                {uploadingKey === f.key && <p className="hint">Uploading…</p>}
                {val && typeof val === 'object' && val.url && (
                  <p className="hint">
                    Uploaded: <a href={val.url} target="_blank" rel="noreferrer">{val.name || val.url}</a>
                  </p>
                )}
                {typeof val === 'string' && val && <p className="hint">Uploaded: {val}</p>}
                {f.validation?.allowedFileTypes && (
                  <p className="hint">Allowed types: {f.validation.allowedFileTypes}</p>
                )}
                {f.validation?.maxFileSizeMB && (
                  <p className="hint">Max size: {f.validation.maxFileSizeMB} MB</p>
                )}
              </div>
            )}
            {err && <p className="error-text">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}
