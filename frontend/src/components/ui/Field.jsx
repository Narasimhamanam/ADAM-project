import React, { useId } from 'react'

/** A visible label above, and a hint or error below. children receives the props that connect them. */
export function Field({ label, hint, error, className = '', children }) {
  const id = useId()
  const message = error || hint
  return <div className={`field ${className}`}>
    <label htmlFor={id}>{label}</label>
    {children({ id, className: 'control', 'aria-invalid': error ? true : undefined, 'aria-describedby': message ? `${id}-note` : undefined })}
    {message && <p id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>{message}</p>}
  </div>
}

export function TextField({ label, hint, error, className, onChange, ...rest }) {
  return <Field {...{ label, hint, error, className }}>
    {props => <input type="text" autoComplete="off" {...rest} {...props} onChange={event => onChange(event.target.value)}/>}
  </Field>
}

/** options: [value, label] pairs */
export function Select({ label, hint, error, className, options, onChange, ...rest }) {
  return <Field {...{ label, hint, error, className }}>
    {props => <select {...rest} {...props} onChange={event => onChange(event.target.value)}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>}
  </Field>
}

export function Check({ label, checked, onChange }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)}/>{label}</label>
}
