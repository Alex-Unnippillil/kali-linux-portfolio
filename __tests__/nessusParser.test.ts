import { parseNessus } from '../workers/nessus-parser';

describe('nessus parser worker', () => {
  test('extracts findings with description and solution', () => {
    const sample = `<?xml version="1.0"?>
<NessusClientData_v2>
  <Report name="Sample">
    <ReportHost name="192.168.0.1">
      <HostProperties>
        <tag name="host-ip">192.168.0.1</tag>
      </HostProperties>
      <ReportItem pluginID="100" pluginName="Test Vuln">
        <risk_factor>Low</risk_factor>
        <description>Some description</description>
        <solution>Apply patch</solution>
        <cvss_base_score>4.0</cvss_base_score>
      </ReportItem>
    </ReportHost>
  </Report>
</NessusClientData_v2>`;
    const findings = parseNessus(sample);
    expect(findings).toEqual([
      {
        host: '192.168.0.1',
        id: '100',
        name: 'Test Vuln',
        cvss: 4.0,
        severity: 'Low',
        description: 'Some description',
        solution: 'Apply patch',
      },
    ]);
  });
});

test('a single host property and an invalid score can still be displayed', () => {
  const sample = '<NessusClientData_v2><Report><ReportHost><HostProperties><tag name="host-ip">demo</tag></HostProperties><ReportItem pluginID="123"><cvss_base_score>none</cvss_base_score></ReportItem></ReportHost></Report></NessusClientData_v2>';
  expect(parseNessus(sample)).toEqual([expect.objectContaining({ host: 'demo', cvss: 0, id: '123' })]);
});
