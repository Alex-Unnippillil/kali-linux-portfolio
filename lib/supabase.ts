// Keep the contact API on the SDK result contract, including non-2xx responses.
export { getServiceClient as getServiceSupabase } from './service-client';

export function getAnonSupabaseServer() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.warn(
      'Supabase anonymous credentials missing; related features disabled',
    );
    return null;
  }
  return {
    from(table: string) {
      return {
        async select() {
          const res = await fetch(`${url}/rest/v1/${table}?select=*`, {
            headers: { apikey: key, Authorization: `Bearer ${key}` },
          });
          if (!res.ok) {
            const error = await res.text();
            return { data: null, error };
          }
          const data = await res.json();

          return { data, error: null };
        },
      };
    },
  };
}
