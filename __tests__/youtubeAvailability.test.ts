import { createMocks } from 'node-mocks-http';
import type { NextApiRequest, NextApiResponse } from 'next';
import directory from '../pages/api/youtube/directory';

it('reports an optional, unconfigured library separately from direct API failure', async () => {
  const env = process.env;
  process.env = { ...env, YOUTUBE_API_KEY: '', NEXT_PUBLIC_YOUTUBE_API_KEY: '' };
  try {
    const direct = createMocks<NextApiRequest, NextApiResponse>({ method: 'GET' });
    await directory(direct.req, direct.res);
    expect(direct.res._getStatusCode()).toBe(503);
    expect(direct.res._getJSONData().error).toMatch(/not configured/);
    const optional = createMocks<NextApiRequest, NextApiResponse>({ method: 'GET', query: { includeAvailability: '1' } });
    await directory(optional.req, optional.res);
    expect(optional.res._getStatusCode()).toBe(200);
    expect(optional.res._getJSONData()).toEqual({ configured: false });
  } finally {
    process.env = env;
  }
});
