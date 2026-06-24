/**
 * Analytics Gateway
 * 
 * PR #9C: Analytics Endpoints - All analytics operations now go through Laravel API.
 * Replaces Supabase-based analytics queries.
 */

import { laravelGet } from '@/integrations/laravel/client';

/**
 * Admin analytics overview response
 */
export interface AdminAnalyticsOverview {
  total_users: number;
  total_providers: number;
  total_listings: number;
  total_bookings: number;
  bookings_today: number;
  bookings_this_week: number;
}

/**
 * Provider analytics response
 */
export interface ProviderAnalytics {
  total_listings: number;
  active_listings: number;
  total_bookings: number;
  bookings_today: number;
  bookings_this_week: number;
  total_revenue: number;
  revenue_today: number;
  revenue_this_week: number;
}

/**
 * Get admin analytics overview
 * 
 * GET /api/v1/admin/analytics/overview
 * 
 * Returns:
 * - total_users
 * - total_providers
 * - total_listings
 * - total_bookings
 * - bookings_today
 * - bookings_this_week
 * 
 * @returns Admin analytics overview
 */
export async function getAdminAnalyticsOverview(): Promise<AdminAnalyticsOverview> {
  const response = await laravelGet<AdminAnalyticsOverview>('/admin/analytics/overview');
  return response;
}

/**
 * Get provider analytics
 * 
 * GET /api/v1/provider/analytics
 * 
 * Returns provider-specific analytics:
 * - total_listings
 * - active_listings
 * - total_bookings
 * - bookings_today
 * - bookings_this_week
 * - total_revenue
 * - revenue_today
 * - revenue_this_week
 * 
 * @returns Provider analytics
 */
export async function getProviderAnalytics(): Promise<ProviderAnalytics> {
  const response = await laravelGet<ProviderAnalytics>('/provider/analytics');
  return response;
}

