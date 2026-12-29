// Indian numbering: thousand, lakh, crore.
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const two = (n) => (n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(' '));

function whole(n) {
  const parts = [];
  if (n >= 10_000_000n) {
    parts.push(`${whole(n / 10_000_000n)} Crore`);
    n %= 10_000_000n;
  }
  let small = Number(n);
  for (const [size, name] of [[100_000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
    if (small >= size) parts.push(`${two(Math.floor(small / size))} ${name}`);
    small %= size;
  }
  if (small) parts.push(two(small));
  return parts.join(' ');
}

/** "123456.50" -> "Rupees One Lakh ... and Fifty Paise Only". Works on text, never floats. */
export function rupeesInWords(amount) {
  const [rupees, paise = ''] = String(amount).split('.');
  const p = Number(paise.padEnd(2, '0').slice(0, 2));
  return `Rupees ${whole(BigInt(rupees)) || 'Zero'}${p ? ` and ${two(p)} Paise` : ''} Only`;
}

export function formatINR(amount) {
  const [rupees, paise = ''] = String(amount).split('.');
  const head = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${head ? `${head},${rupees.slice(-3)}` : rupees}.${paise.padEnd(2, '0')}`;
}
