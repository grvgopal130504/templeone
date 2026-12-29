const zone = { timeZone: 'Asia/Kolkata' };
const dateParts = new Intl.DateTimeFormat('en-GB', { ...zone, day: '2-digit', month: '2-digit', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hour12: false });

/** DD-MM-YYYY in Indian time. */
export const formatDate = (value) => dateParts.format(new Date(value)).replaceAll('/', '-');
export const formatDateTime = (value) => `${formatDate(value)} ${time.format(new Date(value))}`;

/** Formats a decimal string as ₹1,23,456.00 without converting it to a float. */
export function formatINR(amount) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount));
  if (!match) throw new Error(`Invalid amount: ${amount}`);
  const [, sign, whole, fraction = ''] = match;
  const head = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = head ? `${head},${whole.slice(-3)}` : whole;
  return `${sign}₹${grouped}.${fraction.padEnd(2, '0')}`;
}
