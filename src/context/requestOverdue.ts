import type { BorrowRequest } from '../types/eventpool';

const currentDateISO = () => new Date().toISOString().slice(0, 10);

const isBeforeDate = (date: string, currentDate: string) =>
  Boolean(date) && date.slice(0, 10) < currentDate;

export function isRequestOverdue(
  request: BorrowRequest,
  currentDate = currentDateISO()
): boolean {
  return (
    request.status === 'Borrowed' &&
    isBeforeDate(request.expectedReturnDate, currentDate)
  );
}

export function isRequestPickupOverdue(
  request: BorrowRequest,
  currentDate = currentDateISO()
): boolean {
  return (
    request.status === 'Approved' &&
    isBeforeDate(request.pickupDate, currentDate)
  );
}

export function getOverdueDays(
  request: BorrowRequest,
  currentDate = currentDateISO()
): number {
  if (!isRequestOverdue(request, currentDate)) return 0;
  const due = Date.parse(`${request.expectedReturnDate.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${currentDate}T00:00:00Z`);
  return Math.floor((today - due) / (1000 * 60 * 60 * 24));
}
