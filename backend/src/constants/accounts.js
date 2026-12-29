/** Seeded chart of accounts. docs/posting-rules.md says when each is used. */
export const CHART = {
  CASH: ['1000', 'Cash in Hand', 'கையிருப்புப் பணம்', 'ASSET'],
  SANDHA_INCOME: ['4000', 'Sandha Income', 'சந்தா வருமானம்', 'INCOME'],
  FESTIVAL_INCOME: ['4010', 'Festival Contributions', 'திருவிழா பங்களிப்பு', 'INCOME'],
  DONATION_INCOME: ['4100', 'Donation Income', 'நன்கொடை வருமானம்', 'INCOME'],
  ANNADANAM_INCOME: ['4110', 'Annadanam Fund Income', 'அன்னதான நிதி வருமானம்', 'INCOME'],
  BUILDING_INCOME: ['4120', 'Building and Development Fund Income', 'கட்டிட வளர்ச்சி நிதி வருமானம்', 'INCOME'],
  HUNDI_INCOME: ['4200', 'Hundi Income', 'உண்டியல் வருமானம்', 'INCOME'],
  HUNDI_EXCESS: ['4290', 'Hundi Deposit Excess', 'உண்டியல் வைப்பு மிகை', 'INCOME'],
  GENERAL_FUND: ['3000', 'General Fund', 'பொது நிதி', 'EQUITY'],
  PAYABLE: ['2000', 'Expenses Payable', 'செலுத்த வேண்டிய செலவுகள்', 'LIABILITY'],
  HUNDI_SHORTAGE: ['5290', 'Hundi Deposit Shortage', 'உண்டியல் வைப்புக் குறை', 'EXPENSE'],
};

export const FUND_KINDS = {
  GENERAL: 'DONATION_INCOME',
  SPECIAL: 'DONATION_INCOME',
  FESTIVAL: 'FESTIVAL_INCOME',
  ANNADANAM: 'ANNADANAM_INCOME',
  BUILDING: 'BUILDING_INCOME',
};

export const DEFAULT_FUNDS = [
  { name: 'General', nameTa: 'பொது', kind: 'GENERAL', isRestricted: false },
  { name: 'Annadanam', nameTa: 'அன்னதானம்', kind: 'ANNADANAM', isRestricted: true },
  { name: 'Building and development', nameTa: 'கட்டிட வளர்ச்சி', kind: 'BUILDING', isRestricted: true },
];

export const DEFAULT_DENOMINATIONS = [
  ...[500, 200, 100, 50, 20, 10].map((value) => ({ kind: 'NOTE', value })),
  ...[20, 10, 5, 2, 1].map((value) => ({ kind: 'COIN', value })),
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  ['Pooja', 'பூஜை'],
  ['Festival', 'திருவிழா'],
  ['Maintenance', 'பராமரிப்பு'],
  ['Electricity and water', 'மின்சாரம் மற்றும் குடிநீர்'],
  ['Priest payments', 'அர்ச்சகர் ஊதியம்'],
  ['Staff salaries', 'பணியாளர் ஊதியம்'],
  ['Purchases', 'கொள்முதல்'],
  ['Other expenses', 'பிற செலவுகள்'],
].map(([name, nameTa]) => ({ name, nameTa }));

/** The chit book: kept apart from temple funds. */
export const CHIT_CHART = {
  CHIT_CASH: ['C1000', 'Chit Cash', 'சீட்டு ரொக்கம்', 'ASSET'],
  CHIT_FUNDS: ['C2000', 'Chit Member Funds', 'சீட்டு உறுப்பினர் நிதி', 'LIABILITY'],
  CHIT_PRIZE: ['C2100', 'Chit Prize Payable', 'செலுத்த வேண்டிய சீட்டுத் தொகை', 'LIABILITY'],
  CHIT_COMMISSION: ['C4000', 'Chit Commission', 'சீட்டுக் கமிஷன்', 'INCOME'],
};
