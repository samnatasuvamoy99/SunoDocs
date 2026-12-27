const fs = require('node:fs');
(async () => {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('GEMINI_API_KEY is missing.');
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', { headers: { 'x-goog-api-key': key } });
  if (!response.ok) throw new Error(`Model discovery failed: ${response.status}`);
  const { models = [] } = await response.json();
  const names = models.filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/', ''));
  const selected = [process.env.GEMINI_VISION_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3-flash-preview'].find(m => m && names.includes(m));
  if (!selected) throw new Error('No recognized vision model available; available models: ' + names.join(', '));
  const env = fs.readFileSync('.env', 'utf8');
  fs.writeFileSync('.env', /^GEMINI_VISION_MODEL=.*$/m.test(env) ? env.replace(/^GEMINI_VISION_MODEL=.*$/m, `GEMINI_VISION_MODEL="${selected}"`) : env + `\nGEMINI_VISION_MODEL="${selected}"\n`);
  console.log('Configured vision model:', selected);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
