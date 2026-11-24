import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "../../lib/format";

// Label + control + hint/error, wired up for screen readers.
// Usage: <Input label="Email" name="email" error={errors.email} hint="..." />
function useFieldIds(id) {
  const auto = useId();
  const fieldId = id || auto;
  return { fieldId, hintId: `${fieldId}-hint`, errorId: `${fieldId}-error` };
}

function Wrapper({ label, required, hint, error, fieldId, hintId, errorId, className = "", children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="label">
          {label} {required && <span className="text-muted" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={errorId} className="field-error">{error}</p>
      ) : (
        hint && <p id={hintId} className="hint">{hint}</p>
      )}
    </div>
  );
}

const describe = (hint, error, hintId, errorId) => (error ? errorId : hint ? hintId : undefined);

export function Input({ label, hint, error, className, id, trailing, ...props }) {
  const ids = useFieldIds(id);
  return (
    <Wrapper {...{ label, hint, error, className, required: props.required, ...ids }}>
      <div className="relative">
        <input
          id={ids.fieldId}
          className={cn("input", trailing && "pr-11")}
          aria-invalid={!!error}
          aria-describedby={describe(hint, error, ids.hintId, ids.errorId)}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
    </Wrapper>
  );
}

// password field with a show / hide button
export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <Input
      {...props}
      type={show ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="btn btn-ghost btn-icon size-7"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  );
}

export function Select({ label, hint, error, className, id, children, ...props }) {
  const ids = useFieldIds(id);
  return (
    <Wrapper {...{ label, hint, error, className, required: props.required, ...ids }}>
      <select id={ids.fieldId} className="input" aria-invalid={!!error} aria-describedby={describe(hint, error, ids.hintId, ids.errorId)} {...props}>
        {children}
      </select>
    </Wrapper>
  );
}

export function Textarea({ label, hint, error, className, id, ...props }) {
  const ids = useFieldIds(id);
  return (
    <Wrapper {...{ label, hint, error, className, required: props.required, ...ids }}>
      <textarea id={ids.fieldId} className="input" aria-invalid={!!error} aria-describedby={describe(hint, error, ids.hintId, ids.errorId)} {...props} />
    </Wrapper>
  );
}
