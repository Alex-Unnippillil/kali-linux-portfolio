import { parseReport } from './parseReport';

self.onmessage = ({ data }) => {
  self.postMessage({ type: 'progress', data: 10 });
  const findings = parseReport(data.text);
  self.postMessage({ type: 'progress', data: 100 });
  self.postMessage({ type: 'result', data: findings });
};
