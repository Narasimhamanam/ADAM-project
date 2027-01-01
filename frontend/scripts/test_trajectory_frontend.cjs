/**
 * test_trajectory_frontend.cjs
 * Validates frontend trajectory module integrations, route configurations,
 * phase mappings, and API client bindings.
 */
const fs = require('fs');
const path = require('path');

console.log('--- Testing Longitudinal Trajectory Frontend Components ---');

// 1. Verify LongitudinalTrajectory.jsx exists and has required elements
const trajPagePath = path.join(__dirname, '..', 'src', 'pages', 'LongitudinalTrajectory.jsx');
if (!fs.existsSync(trajPagePath)) {
  console.error('FAIL: LongitudinalTrajectory.jsx does not exist!');
  process.exit(1);
}
const trajPageContent = fs.readFileSync(trajPagePath, 'utf8');

const requiredKeywords = [
  'Longitudinal Research History',
  'Observed visit history',
  'Not comparable',
  'RESEARCH_ONLY',
  'Research-Only Analysis Notice',
  'Multi-Signal Longitudinal Trajectory Curve',
  'Trajectory Horizon Exploration',
  'No observed data are available beyond Day',
  'Future disease-onset prediction is not currently validated',
  'Side-by-Side Subject Trajectory Comparison',
  'Extensible Risk Model Architecture & Time-to-Event Governance',
  'NOT AVAILABLE',
  'TreeSHAP',
  'Find cohort literature',
];

for (const kw of requiredKeywords) {
  if (!trajPageContent.includes(kw)) {
    console.error(`FAIL: Missing required keyword in LongitudinalTrajectory.jsx: "${kw}"`);
    process.exit(1);
  }
}
console.log('✓ LongitudinalTrajectory.jsx contains all required research governance, multi-signal, and safety notices.');

// 2. Verify App.jsx routes
const appPath = path.join(__dirname, '..', 'src', 'App.jsx');
const appContent = fs.readFileSync(appPath, 'utf8');
if (!appContent.includes('path="/research/longitudinal" element={<LongitudinalTrajectory') || !appContent.includes('path="/trajectory" element={<Navigate to="/patients"') || !appContent.includes('path="/patients" element={<PatientExplorer')) {
  console.error('FAIL: App.jsx missing /trajectory route!');
  process.exit(1);
}
console.log('✓ App.jsx redirects /trajectory to the Patient Explorer.');

// 3. Verify Sidebar.jsx navigation
const sidebarPath = path.join(__dirname, '..', 'src', 'components', 'layout', 'Sidebar.jsx');
const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');
if (!sidebarContent.includes('/patients')) {
  console.error('FAIL: Sidebar.jsx missing Patient Explorer item!');
  process.exit(1);
}
console.log('✓ Sidebar.jsx includes Patient Explorer navigation.');

// 4. Verify featurePhases.js
const featPath = path.join(__dirname, '..', 'src', 'config', 'featurePhases.js');
const featContent = fs.readFileSync(featPath, 'utf8');
if (!featContent.includes("'/trajectory':") || !featContent.includes('Longitudinal AD Risk Trajectory')) {
  console.error('FAIL: featurePhases.js missing /trajectory configuration!');
  process.exit(1);
}
console.log('✓ featurePhases.js maps /trajectory to Phase 3.');

// 5. Verify client.js API exports
const clientPath = path.join(__dirname, '..', 'src', 'api', 'client.js');
const clientContent = fs.readFileSync(clientPath, 'utf8');
const clientExports = [
  'fetchTrajectorySubjects',
  'fetchSubjectTrajectory',
  'fetchTrajectoryLiterature',
  'compareSubjectTrajectories',
  'fetchTrajectoryEvaluation',
  'fetchRiskModelCapabilities',
];
for (const fn of clientExports) {
  if (!clientContent.includes(`export const ${fn}`)) {
    console.error(`FAIL: client.js missing export "${fn}"`);
    process.exit(1);
  }
}
console.log('✓ client.js exports all trajectory API bindings.');

console.log('ALL FRONTEND INTEGRATION TESTS PASSED SUCCESSFULLY!');
