import { fmtPrice } from '../lib/utils.js';
import DynamicForm from './DynamicForm.jsx';

// The registration form on the public event page: quantity stepper, the
// dynamic form fields, and the submit button. Rendered only when the
// parent has decided registration is possible (event published, open, and
// not sold out) — so a sold-out visitor never sees a form that can only
// fail with a 409 on submit.
export default function RegistrationForm({
  event,
  selectedTicket,
  quantity,
  setQuantity,
  maxQty,
  values,
  setValues,
  errors,
  formError,
  submitting,
  uploadingKey,
  onUploading,
  onSubmit,
}) {
  return (
    <section className="pub-section" id="register-form">
      <h2>Register — {selectedTicket.name}</h2>
      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="qty">Quantity</label>
          <div className="qty-stepper">
            <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>−</button>
            <span id="qty" aria-live="polite">{quantity}</span>
            <button type="button" aria-label="Increase quantity" disabled={quantity >= maxQty} onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}>+</button>
          </div>
          <p className="hint">Up to {maxQty} per order · {selectedTicket.remaining} left in this category</p>
        </div>
        <DynamicForm
          fields={event.formFields || []}
          values={values}
          onChange={setValues}
          slug={event.slug}
          errors={errors}
          uploadingKey={uploadingKey}
          onUploading={onUploading}
        />
        {formError && <div className="alert alert-error">{formError}</div>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting || uploadingKey}>
          {submitting ? 'Registering…' : `Confirm registration · ${fmtPrice((selectedTicket.price || 0) * quantity)}`}
        </button>
      </form>
    </section>
  );
}
