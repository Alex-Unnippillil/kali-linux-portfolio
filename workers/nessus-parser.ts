import { parseNessus } from '../utils/nessusReport';

export { parseNessus };
export type { Finding } from '../utils/nessusReport';

if (typeof self !== 'undefined' && !Reflect.has(self, 'document')) {
  self.onmessage = ({ data }: MessageEvent<string>) => {
    try {
      self.postMessage({ findings: parseNessus(data) });
    } catch {
      self.postMessage({ error: 'Could not parse this report. Choose a Nessus XML file.' });
    }
  };
}
