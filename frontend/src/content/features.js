/** Plain names for the model's inputs. Species names stay as they are. */
const NAMES = {
  age: 'Age', age_cat: 'Age group', male: 'Sex (male)', day: 'Study day',
  clinical_frailty_scale: 'Clinical frailty scale', malnutrition_indicator_sco: 'Malnutrition indicator',
  ppi: 'Proton pump inhibitor', PPI: 'Proton pump inhibitor (PPI)', abx6mo: 'Antibiotics in past 6 months',
  hopsn: 'Hospital stay', polypharm5: 'Five or more medicines',
}
export const featureName = name => NAMES[name] ?? name
export const isSpecies = name => /^[A-Z][a-z]+ [a-z]/.test(name) && !/blocker|agents|inhibitors|cholesterol|analogs/i.test(name)
