import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { NO_FILTERS, type FilterCriteria } from '@/core/filtering/filter';
import {
  criteriaToFormInput,
  validateFilterForm,
  type FilterFormErrors,
  type FilterFormField,
  type FilterFormInput,
} from '@/core/validation/filter-input';

interface FilterPanelProps {
  readonly id: string;
  readonly filters: FilterCriteria;
  readonly onApply: (criteria: FilterCriteria) => void;
  readonly onClear: () => void;
  readonly onClose: () => void;
}

const TEXT_FIELDS: readonly {
  field: FilterFormField;
  label: string;
  hint: string;
}[] = [
  { field: 'minViews', label: 'Minimum views', hint: 'For example 10000, 10K or 1.5M' },
  { field: 'maxViews', label: 'Maximum views', hint: 'Leave empty for no limit' },
  { field: 'minDurationMinutes', label: 'Minimum duration (minutes)', hint: 'For example 15' },
  { field: 'maxDurationMinutes', label: 'Maximum duration (minutes)', hint: 'For example 60' },
];

const CHECKBOXES: readonly {
  field: 'hideShorts' | 'hideLive' | 'hideUpcoming' | 'includeUnknown';
  label: string;
}[] = [
  { field: 'hideShorts', label: 'Hide Shorts' },
  { field: 'hideLive', label: 'Hide live streams' },
  { field: 'hideUpcoming', label: 'Hide upcoming streams' },
  { field: 'includeUnknown', label: 'Include videos with unknown views or duration' },
];

/**
 * The advanced filter form. Validation lives in core (validateFilterForm); this component only
 * holds the typed text and shows errors. Invalid ranges are never applied.
 */
export function FilterPanel({ id, filters, onApply, onClear, onClose }: FilterPanelProps) {
  const baseId = useId();
  const [input, setInput] = useState<FilterFormInput>(() => criteriaToFormInput(filters));
  const [errors, setErrors] = useState<FilterFormErrors>({});
  const [shownFilters, setShownFilters] = useState(filters);
  const inputRefs = useRef(new Map<FilterFormField, HTMLInputElement>());

  // Filters can also change outside this form (the Hide Shorts switch, a removed chip). Take over
  // just those fields, so Apply cannot undo them and text typed into other fields is kept.
  if (filters !== shownFilters) {
    setShownFilters(filters);
    setInput(mergeExternalChanges(input, shownFilters, filters));
  }

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const result = validateFilterForm(input);
    if (!result.ok) {
      setErrors(result.errors);
      const firstInvalid = TEXT_FIELDS.find(({ field }) => result.errors[field] !== undefined);
      if (firstInvalid) inputRefs.current.get(firstInvalid.field)?.focus();
      return;
    }
    setErrors({});
    onApply(result.criteria);
  };

  return (
    <form
      id={id}
      className="ts-panel"
      aria-label="Filters"
      noValidate
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="ts-panel__grid">
        {TEXT_FIELDS.map(({ field, label, hint }) => {
          const inputId = `${baseId}-${field}`;
          const hintId = `${inputId}-hint`;
          const errorId = `${inputId}-error`;
          const error = errors[field];
          return (
            <div className="ts-panel__field" key={field}>
              <label htmlFor={inputId}>{label}</label>
              <input
                id={inputId}
                ref={(element) => {
                  if (element) inputRefs.current.set(field, element);
                  else inputRefs.current.delete(field);
                }}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                value={input[field]}
                aria-invalid={error !== undefined}
                aria-describedby={error === undefined ? hintId : `${errorId} ${hintId}`}
                onChange={(event) => {
                  setInput({ ...input, [field]: event.target.value });
                }}
              />
              <span id={hintId} className="ts-hint">
                {hint}
              </span>
              {error !== undefined && (
                <span id={errorId} className="ts-error">
                  {error}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <fieldset className="ts-panel__checks">
        <legend className="ts-visually-hidden">Result types</legend>
        {CHECKBOXES.map(({ field, label }) => (
          <label key={field} className="ts-check">
            <input
              type="checkbox"
              checked={input[field]}
              onChange={(event) => {
                setInput({ ...input, [field]: event.target.checked });
              }}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="ts-panel__actions">
        <button type="submit" className="ts-btn ts-btn--primary">
          Apply filters
        </button>
        <button
          type="button"
          className="ts-btn"
          onClick={() => {
            setErrors({});
            setInput(criteriaToFormInput(NO_FILTERS));
            onClear();
          }}
        >
          Clear filters
        </button>
        <button type="button" className="ts-btn ts-btn--quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}

/** `input` with every field that differs between `previous` and `next` set to its new value. */
function mergeExternalChanges(
  input: FilterFormInput,
  previous: FilterCriteria,
  next: FilterCriteria,
): FilterFormInput {
  const before = criteriaToFormInput(previous);
  const after = criteriaToFormInput(next);
  const merge = <K extends keyof FilterFormInput>(key: K): FilterFormInput[K] =>
    before[key] === after[key] ? input[key] : after[key];
  return {
    minViews: merge('minViews'),
    maxViews: merge('maxViews'),
    minDurationMinutes: merge('minDurationMinutes'),
    maxDurationMinutes: merge('maxDurationMinutes'),
    hideShorts: merge('hideShorts'),
    hideLive: merge('hideLive'),
    hideUpcoming: merge('hideUpcoming'),
    includeUnknown: merge('includeUnknown'),
  };
}
