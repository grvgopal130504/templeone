/** Today's business date (YYYY-MM-DD) in India. */
export const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
