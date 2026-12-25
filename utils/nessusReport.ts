import { XMLParser } from 'fast-xml-parser';

export interface Finding {
  host: string;
  id: string;
  name: string;
  cvss: number;
  severity: string;
  description: string;
  solution: string;
}

export const parseNessus = (data: string): Finding[] => {
  const parser = new XMLParser({ ignoreAttributes: false, processEntities: false });
  const json = parser.parse(data);
  const reportHosts = json?.NessusClientData_v2?.Report?.ReportHost;
  const hosts = Array.isArray(reportHosts) ? reportHosts : [reportHosts];
  const findings: Finding[] = [];
  hosts.forEach((host: any) => {
    if (!host) return;
    const properties = host.HostProperties?.tag;
    const tags = Array.isArray(properties) ? properties : [properties];
    const hostName = String(host['@_name'] || tags.find(t => t?.['@_name'] === 'host-ip')?.['#text'] || 'unknown');
    const items = Array.isArray(host.ReportItem)
      ? host.ReportItem
      : [host.ReportItem];
    items.forEach((item: any) => {
      if (!item) return;
      const score = Number(item.cvss3_base_score || item.cvss_base_score || 0);
      const finding: Finding = {
        host: hostName,
        id: String(item['@_pluginID'] || ''),
        name: String(item['@_pluginName'] || ''),
        cvss: Number.isFinite(score) && score >= 0 && score <= 10 ? score : 0,
        severity: String(item.risk_factor || 'Unknown'),
        description: String(item.description || ''),
        solution: String(item.solution || ''),
      };
      findings.push(finding);
    });
  });
  return findings;
};
