import { createClient } from '@supabase/supabase-js';
import config from './cloud-config.json';
if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  window.thiesCloudClient = createClient(config.url, config.publishableKey, {
    auth: { storageKey: 'TM.road-to-thies.auth.v1', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
