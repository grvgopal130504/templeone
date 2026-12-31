import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';

const invalid = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }]);

/** Checks the festival and sponsor a payment or expense is tagged with. */
export async function festivalLink(tx, templeId, { festivalId, sponsorId }) {
  if (!festivalId) {
    if (sponsorId) throw invalid('sponsorId', 'Choose the festival too');
    return { festivalId: null };
  }
  // Holds the festival so it cannot be settled while this is being recorded.
  await tx.$queryRaw`SELECT 1 FROM festivals WHERE id = ${festivalId}::uuid AND temple_id = ${templeId}::uuid FOR UPDATE`;
  const festival = await tx.festival.findFirst({ where: { id: festivalId, templeId } });
  if (!festival) throw invalid('festivalId', 'Unknown festival');
  if (festival.status !== 'PLANNED') throw new AppError(409, 'FESTIVAL_CLOSED', 'This festival is settled or cancelled');
  if (sponsorId && !(await tx.sponsor.findFirst({ where: { id: sponsorId, festivalId, templeId } }))) throw invalid('sponsorId', 'Unknown sponsor');
  return { festivalId, sponsorId: sponsorId ?? null };
}

export async function openFestivals(templeId) {
  const rows = await prisma.festival.findMany({
    where: { templeId, status: 'PLANNED' },
    select: { id: true, name: true, sponsors: { select: { id: true, name: true } } },
    orderBy: { startDate: 'asc' },
  });
  return rows;
}

/** A settled festival's totals are final: reopen it before undoing its money. */
export async function assertNotSettled(tx, templeId, festivalId) {
  if (!festivalId) return;
  await tx.$queryRaw`SELECT 1 FROM festivals WHERE id = ${festivalId}::uuid AND temple_id = ${templeId}::uuid FOR UPDATE`;
  if (await tx.festival.count({ where: { id: festivalId, templeId, status: 'SETTLED' } })) {
    throw new AppError(409, 'FESTIVAL_CLOSED', 'This festival is settled. Reopen it first');
  }
}
