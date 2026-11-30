import { readFile, writeFile } from 'node:fs/promises';
const outputs = JSON.parse(await readFile(process.argv[2], 'utf8'));
const bookingApiUrl = outputs.find((x) => x.OutputKey === 'BookingApiUrl')?.OutputValue;
const turnstileSiteKey = process.env.TURNSTILE_SITE_KEY;
if (!bookingApiUrl || !turnstileSiteKey)
  throw Error('Booking API output and Turnstile site key are required');
await writeFile('config.json', JSON.stringify({ bookingApiUrl, turnstileSiteKey }, null, 2) + '\n');
