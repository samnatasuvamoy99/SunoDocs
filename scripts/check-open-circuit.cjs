// Explicit live-provider check; excluded from the automated test commands.
require('./register-ts.cjs');
const fs = require('node:fs');
const { PDFDocument, rgb } = require('pdf-lib');
const { analyzeVisualPage } = require('../src/lib/visual/vision.ts');
const { deriveCircuitConstraint } = require('../src/lib/visual/evidence.ts');
const originalFetch = global.fetch;
global.fetch = async (...args) => {
  const response = await originalFetch(...args);
  if (response.status === 400) {
    const error = await response.clone().json().catch(() => null);
    console.error('Fixture request validation:', error?.error?.message ?? 'HTTP 400');
  }
  return response;
};

(async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 500]);
  const line = (x1, y1, x2, y2, color = rgb(0, 0, 0)) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 2, color });
  page.drawText('Circuit diagram: battery, resistor and switch', { x: 45, y: 455, size: 18 });
  page.drawText('Written assumption: Assume the switch is closed.', { x: 45, y: 55, size: 13 });
  line(100, 150, 100, 230); line(100, 270, 100, 350); line(100, 350, 250, 350);
  line(70, 270, 130, 270); line(85, 230, 115, 230);
  page.drawText('12 V', { x: 45, y: 290, size: 14 });
  page.drawRectangle({ x: 250, y: 335, width: 100, height: 30, borderWidth: 2, borderColor: rgb(0, 0, 0), color: rgb(1, 1, 1) });
  page.drawText('6 ohm', { x: 265, y: 385, size: 14 });
  line(350, 350, 480, 350); line(480, 350, 480, 150);
  line(100, 150, 270, 150); line(340, 150, 480, 150);
  page.drawCircle({ x: 270, y: 150, size: 3 }); page.drawCircle({ x: 340, y: 150, size: 3 });
  line(270, 150, 330, 195); // Lever visibly misses its second contact.
  const orange = rgb(0.95, 0.45, 0.05);
  line(160, 320, 220, 320, orange); line(220, 320, 210, 327, orange); line(220, 320, 210, 313, orange);
  page.drawText('Indicated current direction', { x: 125, y: 295, size: 10, color: orange });
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync('artifacts/open-circuit-check.pdf', await pdf.save());
  const result = await analyzeVisualPage({ pdf, pageNumber: 1, surroundingText: 'Written assumption: Assume the switch is closed.' });
  const item = result.elements.find(element => element.evidence?.circuit);
  if (!item) throw new Error('Vision did not identify the circuit.');
  const constraint = deriveCircuitConstraint(item.evidence.circuit);
  const passed = item.evidence.circuit.switchStates.includes('OPEN') && item.evidence.circuit.voltageV === 12 && item.evidence.circuit.resistanceOhm === 6 && constraint.currentFlow === 'NONE';
  fs.writeFileSync('artifacts/open-circuit-check.json', JSON.stringify({ passed, ...result, constraint }, null, 2));
  if (!passed) throw new Error('Live recognition did not match the known open-circuit fixture. See artifacts/open-circuit-check.json.');
  console.log('Live PDF recognition passed: open switch, 12 V, 6 ohm, zero ideal current. Model:', result.model);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
