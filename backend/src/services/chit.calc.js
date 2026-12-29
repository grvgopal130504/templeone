import { Decimal, ZERO } from '../utils/money.js';

// Pure calculations. docs/chit-rules.md describes each rule.

const percentOf = (value, percent) => new Decimal(value).times(percent).dividedBy(100).toDecimalPlaces(2, Decimal.ROUND_DOWN);
export const commissionOf = (g) => percentOf(g.chitValue, g.commissionPercent);
export const maxDiscountOf = (g) => percentOf(g.chitValue, g.maxDiscountPercent);
export const instalmentOf = (g) => new Decimal(g.chitValue).dividedBy(g.tickets);

/** Each ticket's share of the pool, in ticket order. The shares add up to the pool exactly. */
export function shares(pool, tickets, unit) {
  const u = new Decimal(unit);
  const base = new Decimal(pool).dividedBy(tickets).dividedBy(u).floor().times(u);
  const left = new Decimal(pool).minus(base.times(tickets));
  const extra = left.dividedBy(u).floor().toNumber();
  const fraction = left.minus(u.times(extra));
  return Array.from({ length: tickets }, (_, i) => base.plus(i < extra ? u : ZERO).plus(i === 0 ? fraction : ZERO));
}

export function auctionFigures(group, discount) {
  const commission = commissionOf(group);
  const d = new Decimal(discount);
  return { discount: d, commission, prize: new Decimal(group.chitValue).minus(d), shares: shares(d.minus(commission), group.tickets, group.roundingUnit) };
}
