import type { AuthUser } from './auth'

export function getDefaultRouteForUser(user: AuthUser | null): string {
  if (!user) return '/login'
  const roles = user.roles
  if (roles.includes('super_admin') || roles.includes('ops_manager')) return '/dashboard'
  if (roles.includes('central_dispatcher')) return '/dispatch'
  if (roles.includes('crew_roster')) return '/fleet/crew'
  if (roles.includes('counter_manager') || roles.includes('booking_clerk')) return '/booking'
  if (roles.includes('lineman')) return '/ops/lineman'
  if (roles.includes('supervisor')) return '/ops/supervisor'
  if (roles.includes('checker')) return '/ops/checker'
  if (roles.includes('workshop_engineer')) return '/workshop'
  if (roles.includes('accounts')) return '/accounts'
  return '/booking'
}
