const finite = Number.isFinite
export const MISSING = 'Not recorded'
/** A score between 0 and 1 as a percentage. One decimal only where rounding would hide it. */
export const percent = (value, digits = 0) => finite(value) ? `${(value * 100).toFixed(digits)}%` : 'Not available'
export const number = (value, digits = 3) => finite(value) ? value.toFixed(digits).replace('-', '−') : 'Not available'
export const range = (ci, digits = 3) => ci ? `${number(ci[0], digits)} to ${number(ci[1], digits)}` : 'No range recorded'
export const signed = (value, digits = 3) => finite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(digits)}` : 'Not available'
export const recorded = (value, digits) => value == null ? MISSING : digits === undefined ? String(value) : value.toFixed(digits)
export const yesNo = value => value === 1 ? 'Yes' : value === 0 ? 'No' : MISSING
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
export const label = diagnosis => diagnosis === 1 ? "Alzheimer's" : diagnosis === 0 ? 'Control' : MISSING
