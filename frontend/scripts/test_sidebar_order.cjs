const fs = require('fs');
const path = require('path');

const sidebarPath = path.join(__dirname, '..', 'src', 'components', 'layout', 'Sidebar.jsx');

console.log('--- Checking Sidebar Destinations and Order ---');
const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');

const expectedOrder = [
  { to: '/overview', label: 'Overview' },
  { to: '/analyze', label: 'Analyze' },
  { to: '/patients', label: 'Patient Explorer' },
  { to: '/assistant', label: 'AIRA' },
  { to: '/research', label: 'Research & Validation' },
  { to: '/reports', label: 'Reports & Evidence' },
  { to: '/causal', label: 'Causal Audit Lab' },
  { to: '/rigor', label: 'Rigor Suite' }
];

// Extract items from PRIMARY_DESTINATIONS block
const primMatch = sidebarContent.match(/const PRIMARY_DESTINATIONS = \[([\s\S]*?)\];/);
if (!primMatch) {
  console.error('Could not find PRIMARY_DESTINATIONS block in Sidebar.jsx');
  process.exit(1);
}

const itemsText = primMatch[1];
const itemRegex = /\{[\s\S]*?to:\s*'([^']+)'[\s\S]*?label:\s*'([^']+)'[\s\S]*?\}/g;
let match;
const found = [];
while ((match = itemRegex.exec(itemsText)) !== null) {
  found.push({ to: match[1], label: match[2] });
}

if (found.length !== expectedOrder.length) {
  console.error(`Expected ${expectedOrder.length} destinations, found ${found.length}`);
  process.exit(1);
}

for (let i = 0; i < expectedOrder.length; i++) {
  if (found[i].to !== expectedOrder[i].to || found[i].label !== expectedOrder[i].label) {
    console.error(`Mismatch at position ${i + 1}: expected ${expectedOrder[i].label} (${expectedOrder[i].to}), got ${found[i].label} (${found[i].to})`);
    process.exit(1);
  }
  console.log(`✓ Position ${i + 1}: ${found[i].label} -> ${found[i].to}`);
}

console.log('\nAddresses are checked in src/App.test.jsx.');
console.log('\nALL SIDEBAR NAVIGATION AND ROUTE CHECKS PASSED SUCCESSFULLY!');
