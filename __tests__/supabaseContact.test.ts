/** @jest-environment node */
import { getServiceSupabase } from '../lib/supabase';

describe('contact storage transport', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-only' };
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it.each([401, 403, 503])('returns the SDK error on HTTP %i', async (status) => {
    const request = jest.spyOn(global, 'fetch').mockResolvedValue(
      Response.json({ message: 'unavailable' }, { status }),
    );
    const client = getServiceSupabase();
    expect(client).not.toBeNull();
    const response = await client!.from('contact_messages').insert([{ message: 'example' }]);
    expect(request).toHaveBeenCalled();
    expect(response.status).toBe(status);
    expect(response.error?.message).toBe('unavailable');
  });
});
