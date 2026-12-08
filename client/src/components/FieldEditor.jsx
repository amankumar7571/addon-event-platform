import { useState } from 'react';
import { FIELD_TYPES } from './DynamicForm.jsx';
import { uid } from '../lib/utils.js';

export const SECTION_TYPES = [
  { value: 'about', label: 'About' },
  { value: 'schedule', label: 'Schedule / Agenda' },
  { value: 'speakers', label: 'Speakers' },
  { value: 'sponsors', label: 'Sponsors' },
  { value: 'venue', label: 'Venue' },
  { value: 'faqs', label: 'FAQs' },
  { value: 'contact', label: 'Contact' },
  { value: 'custom', label: 'Custom' },
];

export function blankField() {
  return {
    _id: 'new-' + uid(),
    key: 'field_' + uid().slice(0, 6),
    label: '',
    type: 'short_text',
    required: false,
    placeholder: '',
    options: [],
    validation: { allowedFileTypes: '' },
    order: 0,
  };
}

export function blankSection(type = 'custom') {
  return {
    _id: 'new-' + uid(),
    type,
    title: SECTION_TYPES.find((s) => s.value === type)?.label || 'Section',
    body: '',
    visible: true,
    order: 0,
    items: [],
  };
}

export function blankItem() {
  return { title: '', subtitle: '', text: '', image: '' };
}

// Form-field builder: add/remove/reorder, all 10 types, options + validation.
export function FieldEditor({ fields, onChange }) {
  const sorted = [...fields].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  function commit(list) {
    onChange(list.map((f, i) => ({ ...f, order: i })));
  }
  function update(idx, patch) {
    const next = sorted.map((f, i) => (i === idx ? { ...f, ...patch } : f));
    commit(next);
  }
  function updateValidation(idx, patch) {
    const f = sorted[idx];
    update(idx, { validation: { ...(f.validation || {}), ...patch } });
  }
  function move(idx, dir) {
    const next = [...sorted];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  }
  function remove(idx) {
    commit(sorted.filter((_, i) => i !== idx));
  }
  function add() {
    commit([...sorted, { ...blankField(), order: sorted.length }]);
  }
  const needsOptions = (t) => ['dropdown', 'radio', 'checkbox'].includes(t);

  return (
    <div>
      {sorted.map((f, i) => {
        // Stable per-field id base so every label is associated with its
        // input (htmlFor/id). f._id is a Mongo id or a 'new-…' client id.
        const fid = (suffix) => `fe-${f._id}-${suffix}`;
        return (
        <div className="card field-card" key={f._id || i} style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button type="button" className="icon-btn" aria-label="Move field up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="icon-btn" aria-label="Move field down" disabled={i === sorted.length - 1} onClick={() => move(i, 1)}>↓</button>
            </div>
            <div className="grow" style={{ flex: 1 }}>
              <div className="field-row two">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={fid('label')}>Label *</label>
                  <input id={fid('label')} type="text" value={f.label || ''} placeholder="e.g. Full Name"
                    onChange={(e) => update(i, { label: e.target.value })} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={fid('type')}>Type</label>
                  <select id={fid('type')} value={f.type} onChange={(e) => update(i, { type: e.target.value })}>
                    {FIELD_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <button type="button" className="icon-btn danger" aria-label="Remove field" onClick={() => remove(i)}>✕</button>
          </div>

          <div className="field-row two" style={{ marginTop: 12 }}>
            <div className="field">
              <label htmlFor={fid('key')}>Field key</label>
              <input id={fid('key')} type="text" value={f.key || ''} onChange={(e) => update(i, { key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} />
              <p className="hint">Used in registration data. Letters, numbers and _ only.</p>
            </div>
            <div className="field">
              <label htmlFor={fid('placeholder')}>Placeholder</label>
              <input id={fid('placeholder')} type="text" value={f.placeholder || ''} onChange={(e) => update(i, { placeholder: e.target.value })} />
            </div>
          </div>

          <label className="check-line">
            <input type="checkbox" checked={!!f.required} onChange={(e) => update(i, { required: e.target.checked })} />
            Required field
          </label>

          {needsOptions(f.type) && (
            <div className="field">
              <label htmlFor={fid('options')}>Options (one per line)</label>
              <textarea
                id={fid('options')}
                value={(f.options || []).join('\n')}
                placeholder={'Option 1\nOption 2'}
                onChange={(e) => update(i, { options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })}
              />
            </div>
          )}

          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14, padding: '6px 0' }}>
              Validation rules
            </summary>
            <div className="field-row two" style={{ marginTop: 10 }}>
              {(f.type === 'short_text' || f.type === 'long_text') && (
                <>
                  <div className="field">
                    <label htmlFor={fid('minLength')}>Min length</label>
                    <input id={fid('minLength')} type="number" min="0" value={f.validation?.minLength ?? ''} onChange={(e) => updateValidation(i, { minLength: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={fid('maxLength')}>Max length</label>
                    <input id={fid('maxLength')} type="number" min="0" value={f.validation?.maxLength ?? ''} onChange={(e) => updateValidation(i, { maxLength: e.target.value })} />
                  </div>
                </>
              )}
              {f.type === 'number' && (
                <>
                  <div className="field">
                    <label htmlFor={fid('min')}>Minimum value</label>
                    <input id={fid('min')} type="number" value={f.validation?.min ?? ''} onChange={(e) => updateValidation(i, { min: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={fid('max')}>Maximum value</label>
                    <input id={fid('max')} type="number" value={f.validation?.max ?? ''} onChange={(e) => updateValidation(i, { max: e.target.value })} />
                  </div>
                </>
              )}
              {(f.type === 'short_text' || f.type === 'long_text' || f.type === 'phone') && (
                <div className="field">
                  <label htmlFor={fid('pattern')}>Pattern (regex)</label>
                  <input id={fid('pattern')} type="text" value={f.validation?.pattern ?? ''} placeholder="e.g. ^[A-Z]+$"
                    onChange={(e) => updateValidation(i, { pattern: e.target.value })} />
                </div>
              )}
              {f.type === 'file' && (
                <>
                  <div className="field">
                    <label htmlFor={fid('fileTypes')}>Allowed file types (comma-separated)</label>
                    <input id={fid('fileTypes')} type="text" value={f.validation?.allowedFileTypes ?? ''} placeholder=".pdf, .jpg, .png"
                      onChange={(e) => updateValidation(i, { allowedFileTypes: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={fid('fileSize')}>Max file size (MB)</label>
                    <input id={fid('fileSize')} type="number" min="0" step="0.5" value={f.validation?.maxFileSizeMB ?? ''} onChange={(e) => updateValidation(i, { maxFileSizeMB: e.target.value })} />
                  </div>
                </>
              )}
            </div>
          </details>
        </div>
        );
      })}
      {sorted.length === 0 && <div className="alert alert-warn">No form fields yet — add at least a name and email field.</div>}
      <button type="button" className="btn" onClick={add}>+ Add form field</button>
    </div>
  );
}

// Landing-page section builder: drag-and-drop + up/down, hide/show, edit.
export function SectionEditor({ sections, onChange }) {
  const sorted = [...sections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const [dragIdx, setDragIdx] = useState(null);

  function commit(list) {
    onChange(list.map((s, i) => ({ ...s, order: i })));
  }
  function update(idx, patch) {
    commit(sorted.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }
  function move(idx, dir) {
    const next = [...sorted];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  }
  function remove(idx) {
    commit(sorted.filter((_, i) => i !== idx));
  }
  function add(type) {
    commit([...sorted, { ...blankSection(type), order: sorted.length }]);
  }
  function onDrop(idx) {
    if (dragIdx === null || dragIdx === idx) return;
    const next = [...sorted];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(idx, 0, moved);
    commit(next);
    setDragIdx(null);
  }
  function updateItem(secIdx, itemIdx, patch) {
    const items = (sorted[secIdx].items || []).map((it, i) => (i === itemIdx ? { ...it, ...patch } : it));
    update(secIdx, { items });
  }
  function addItem(secIdx) {
    update(secIdx, { items: [...(sorted[secIdx].items || []), blankItem()] });
  }
  function removeItem(secIdx, itemIdx) {
    update(secIdx, { items: (sorted[secIdx].items || []).filter((_, i) => i !== itemIdx) });
  }

  return (
    <div>
      {sorted.map((s, i) => {
        // Stable per-section id base so every label is associated with its
        // input (htmlFor/id). s._id is a Mongo id or a 'new-…' client id.
        const sid = (suffix) => `se-${s._id}-${suffix}`;
        return (
        <div
          key={s._id || i}
          className={`section-item ${dragIdx === i ? 'dragging' : ''}`}
          draggable
          onDragStart={() => setDragIdx(i)}
          onDragEnd={() => setDragIdx(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => onDrop(i)}
        >
          <div className="section-item-head">
            <span className="drag-handle" title="Drag to reorder" aria-hidden="true">⠿</span>
            <div className="grow">
              <div className="sec-title">{s.title || '(Untitled section)'}</div>
              <div className="sec-type">{SECTION_TYPES.find((t) => t.value === s.type)?.label || s.type} · {(s.items || []).length} item(s)</div>
            </div>
            <button type="button" className="icon-btn" aria-label="Move section up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="icon-btn" aria-label="Move section down" disabled={i === sorted.length - 1} onClick={() => move(i, 1)}>↓</button>
            <label className="toggle" title={s.visible ? 'Visible on public page' : 'Hidden from public page'}>
              <input type="checkbox" checked={!!s.visible} onChange={(e) => update(i, { visible: e.target.checked })} />
              <span className="slider" />
            </label>
            <button type="button" className="icon-btn danger" aria-label="Remove section" onClick={() => remove(i)}>✕</button>
          </div>

          <div className="field-row two" style={{ marginTop: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={sid('type')}>Section type</label>
              <select id={sid('type')} value={s.type} onChange={(e) => update(i, { type: e.target.value })}>
                {SECTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={sid('title')}>Title</label>
              <input id={sid('title')} type="text" value={s.title || ''} onChange={(e) => update(i, { title: e.target.value })} />
            </div>
          </div>
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor={sid('body')}>Body text</label>
            <textarea id={sid('body')} value={s.body || ''} onChange={(e) => update(i, { body: e.target.value })} />
          </div>

          {(s.items || []).map((it, j) => (
            <div key={j} style={{ border: '1px dashed var(--line-strong)', borderRadius: 8, padding: 12, marginBottom: 8 }}>
              <div className="field-row two">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={sid(`item-${j}-title`)}>{s.type === 'schedule' ? 'Session title' : s.type === 'faqs' ? 'Question' : 'Title'}</label>
                  <input id={sid(`item-${j}-title`)} type="text" value={it.title || ''} onChange={(e) => updateItem(i, j, { title: e.target.value })} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={sid(`item-${j}-subtitle`)}>{s.type === 'schedule' ? 'Time' : s.type === 'speakers' ? 'Role' : 'Subtitle'}</label>
                  <input id={sid(`item-${j}-subtitle`)} type="text" value={it.subtitle || ''} onChange={(e) => updateItem(i, j, { subtitle: e.target.value })} />
                </div>
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label htmlFor={sid(`item-${j}-text`)}>{s.type === 'faqs' ? 'Answer' : 'Text'}</label>
                <textarea id={sid(`item-${j}-text`)} value={it.text || ''} style={{ minHeight: 64 }} onChange={(e) => updateItem(i, j, { text: e.target.value })} />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor={sid(`item-${j}-image`)}>Image URL (optional)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input id={sid(`item-${j}-image`)} type="url" value={it.image || ''} placeholder="https://…" onChange={(e) => updateItem(i, j, { image: e.target.value })} style={{ flex: 1 }} />
                  <button type="button" className="btn btn-sm" onClick={() => removeItem(i, j)}>Remove</button>
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-sm" onClick={() => addItem(i)}>
            + Add item to this section
          </button>
        </div>
        );
      })}

      <div className="field">
        <div style={{ display: 'block', fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Add a section</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {SECTION_TYPES.map((t) => (
            <button key={t.value} type="button" className="btn btn-sm" onClick={() => add(t.value)}>
              + {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
