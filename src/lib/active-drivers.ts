export type ActiveDriver = { email: string; name?: string; phone?: string };

// Historical order snapshots are not proof that a driver is still on the team.
export function findActiveDriver(drivers: ActiveDriver[], email?: string | null) {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return undefined;
  return drivers.find(driver => driver.email.trim().toLowerCase() === normalized);
}