export function validateClubAccessRequestSubmission(body) {
  const clubName = typeof body.clubName === 'string' ? body.clubName.trim() : '';
  const representativeName =
    typeof body.representativeName === 'string'
      ? body.representativeName.trim()
      : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (
    !clubName ||
    clubName.length > 120 ||
    !representativeName ||
    representativeName.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254
  ) {
    return null;
  }
  return { clubName, representativeName, email };
}
