import report from '../../components/apps/openvas/fixtures/demo-report.json';

// A fixed training fixture. Query parameters are never used as destinations.
export default function handler(req, res) {
  if (process.env.FEATURE_TOOL_APIS !== 'enabled') {
    return res.status(501).json({ error: 'Simulation API disabled' });
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  return res.status(200).send(report.reportText);
}
