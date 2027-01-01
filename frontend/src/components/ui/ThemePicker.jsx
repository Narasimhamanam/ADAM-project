import React from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { theme, useThemeChoice } from '../../theme'

const CHOICES = [['system', 'System', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]]

export default function ThemePicker() {
  const choice = useThemeChoice()
  return <fieldset className="theme-picker"><legend className="sr-only">Theme</legend>
    {CHOICES.map(([value, label, Icon]) => <label key={value} title={label}>
      <input type="radio" name="theme" value={value} checked={choice === value} onChange={() => theme.choose(value)}/>
      <Icon size={18} aria-hidden="true"/><span>{label}</span></label>)}
  </fieldset>
}
