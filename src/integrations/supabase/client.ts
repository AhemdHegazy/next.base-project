/**
 * PR #9: Supabase Runtime Disabled
 * 
 * This file is kept ONLY for type imports. All runtime Supabase usage is DISABLED.
 * 
 * DO NOT import this file for runtime operations. Use Laravel API instead:
 * - @/integrations/laravel/client for API calls
 * - @/services/adminGateway for admin operations
 * - @/services/providerGateway for provider operations
 * 
 * Type imports are allowed:
 * - import type { Database, Tables } from '@/integrations/supabase/types'
 */

// PR #9: Runtime flag - defaults to disabled
const SUPABASE_RUNTIME_DISABLED = import.meta.env.VITE_SUPABASE_RUNTIME_DISABLED !== 'false';

/**
 * PR #9: Supabase client is DISABLED at runtime.
 * 
 * This export throws an error if accessed. Only type imports are allowed.
 * 
 * If you need Supabase for migration tools, set VITE_SUPABASE_RUNTIME_DISABLED=false
 * (but this should only be used in migration scripts, not in the main app)
 */
export const supabase = new Proxy({} as any, {
  get(_target, prop) {
    if (import.meta.env.DEV) {
      throw new Error(
        `❌ PR #9: Supabase runtime usage is DISABLED.\n` +
        `Attempted to access: supabase.${String(prop)}\n\n` +
        `All data operations must use Laravel API endpoints.\n` +
        `- Use @/integrations/laravel/client for API calls\n` +
        `- Use @/services/adminGateway for admin operations\n` +
        `- Use @/services/providerGateway for provider operations\n\n` +
        `If you need Supabase for migration tools, set VITE_SUPABASE_RUNTIME_DISABLED=false`
      );
    }
    throw new Error('Supabase runtime usage is disabled. Use Laravel API instead.');
  }
});

// Re-export types (these are allowed)
export type { Database } from './types';
export type { Tables } from './types';