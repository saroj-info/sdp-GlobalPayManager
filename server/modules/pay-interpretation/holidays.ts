import { auAwardsRepository } from "../auAwards/repository";

/**
 * Public holidays between two days for a state (every state when none is given).
 * `loaded` is false when a calendar year in the range has no holidays stored at all: then "no
 * holiday matched" means nothing, and the engine asks for a review.
 */
export async function loadAuHolidays(args: { workState: string | null; fromDate: string; toDate: string }) {
  const { workState, fromDate, toDate } = args;
  if (!fromDate || !toDate) return { holidayDates: new Set<string>(), hasUnverifiedHolidays: false, holidaysLoaded: true };

  const rows = await auAwardsRepository.listPublicHolidays({
    countryCode: "AU",
    jurisdiction: workState || undefined,
    fromDate: `${fromDate.slice(0, 4)}-01-01`,
    toDate: `${toDate.slice(0, 4)}-12-31`,
  });
  const inRange = rows.filter((h) => h.holidayDate >= fromDate && h.holidayDate <= toDate);
  const yearsStored = new Set(rows.map((h) => h.holidayDate.slice(0, 4)));
  let holidaysLoaded = true;
  for (let year = Number(fromDate.slice(0, 4)); year <= Number(toDate.slice(0, 4)); year++) {
    if (!yearsStored.has(String(year))) holidaysLoaded = false;
  }
  return {
    holidayDates: new Set(inRange.map((h) => h.holidayDate)),
    hasUnverifiedHolidays: inRange.some((h) => !h.isVerified),
    holidaysLoaded,
  };
}
