const currentDateISO = () => new Date().toISOString().slice(0, 10);

const isBeforeDate = (date, currentDate) =>
  typeof date === 'string' && date.slice(0, 10) < currentDate;

export const isPickupOverdue = (request, currentDate = currentDateISO()) =>
  request.status === 'Approved' &&
  isBeforeDate(request.pickupDate, currentDate);

export const canRequesterCancel = (request) =>
  ['Pending', 'Approved'].includes(request.status);

export const canOwnerCancelPickup = (request, currentDate = currentDateISO()) =>
  isPickupOverdue(request, currentDate);

export const getOverdueFlags = (request, currentDate = currentDateISO()) => ({
  isOverdue:
    request.status === 'Borrowed' &&
    isBeforeDate(request.expectedReturnDate, currentDate),
  isPickupOverdue: isPickupOverdue(request, currentDate),
});
