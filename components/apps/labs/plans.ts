import type { DesktopLab } from '../../../data/desktopLabs';

export type PlannerId = Extract<DesktopLab, {kind: 'planner'}>['id'];
type Field = [label: string, unit: string, min: number, max: number, step?: number];
type Measure = [name: string, value: string, utilization: number];
export type Result = {
  value: string;
  label: string;
  guidance: string;
  measures: Measure[];
  warning?: boolean;
};

type Plan = {
  fields: Field[];
  presets: Record<string, number[]>;
  method: string;
  evaluate: (numbers: number[]) => Result;
};

const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 1 ? 4 : 2 });
const duration = (minutes: number) => {
  const seconds = Math.round(Math.abs(minutes) * 60);
  if (seconds < 60) return seconds + ' s';
  if (seconds < 3600) return number(seconds / 60) + ' min';
  return number(seconds / 3600) + ' h';
};

export const plans: Record<PlannerId, Plan> = {
  'lab-planner': {
    fields: [
      ['CPU available', 'vCPU', 1, 1024], ['CPU per VM', 'vCPU', 1, 128],
      ['Memory available', 'GiB', 1, 8192], ['Memory per VM', 'GiB', 1, 512],
      ['Disk available', 'GiB', 1, 65536], ['Disk per VM', 'GiB', 1, 2048],
    ],
    presets: { Laptop: [8, 2, 12, 4, 240, 40], Workstation: [16, 4, 60, 8, 512, 64], Classroom: [64, 2, 128, 4, 1000, 48] },
    method: 'Use the resources left after reserving space for the host. Divide each by the per-machine requirement and round down. The smallest result sets the limit, without overcommit.',
    evaluate([cpu, perCpu, memory, perMemory, disk, perDisk]) {
      const resources = [['CPU', cpu, perCpu, 'vCPU'], ['Memory', memory, perMemory, 'GiB'], ['Disk', disk, perDisk, 'GiB']] as const;
      const available = resources.map(([, total, each]) => Math.floor(total / each));
      const count = Math.min(...available);
      const limits = resources.filter((_, i) => available[i] === count);
      const extra = limits.map(([label, total, each, unit]) =>
        number((count + 1) * each - total) + ' ' + unit + ' of ' + label.toLowerCase());
      return {
        value: String(count), label: count === 1 ? 'virtual machine fits' : 'virtual machines fit', warning: count === 0,
        guidance: 'To fit ' + (count + 1) + ', add ' + extra.join(' and ') + '.',
        measures: resources.map(([label, total, each, unit]) =>
          [label, number(count * each) + ' / ' + number(total) + ' ' + unit, count * each / total]),
      };
    },
  },
  'retention-planner': {
    fields: [['Daily ingest', 'GiB', 0.01, 100000, 0.01], ['Retention', 'days', 1, 3650],
      ['Copies incl. primary', 'copies', 1, 12], ['Stored after compression', '%', 1, 100],
      ['Capacity', 'GiB', 1, 100000000]],
    presets: { Pilot: [4, 30, 2, 65, 256], Department: [20, 90, 2, 50, 1500] },
    method: 'Daily volume × retention days × total copies × stored percentage. The estimate assumes steady ingest and excludes index overhead.',
    evaluate([daily, days, copies, ratio, total]) {
      const rate = daily * copies * ratio / 100;
      const required = Number((rate * days).toFixed(4));
      const fits = Math.floor((total + 1e-9) / rate);
      return { value: number(required), label: 'GiB needed', warning: required > total,
        guidance: 'This capacity holds ' + number(fits) + ' full days. ' + (required > total
          ? 'Add ' + number(required - total) + ' GiB to meet retention.' : number(total - required) + ' GiB remains available.'),
        measures: [['Storage used', number(required / total * 100) + '%', required / total],
          ['Compressed volume', ratio + '% of input', ratio / 100]] };
    },
  },
  'restore-planner': {
    fields: [['Backup size', 'GiB', 1, 100000], ['Restore rate', 'MiB/s', 1, 10000],
      ['Verification', 'min', 0, 1440], ['Time objective', 'min', 1, 10080]],
    presets: { Workstation: [180, 96, 8, 60], Archive: [2400, 125, 25, 240] },
    method: 'Convert GiB to MiB, divide by sustained MiB per second and add verification time. The recovery time objective is the full allowed outage.',
    evaluate([size, speed, verification, target]) {
      const transfer = size * 1024 / speed / 60;
      const time = transfer + verification;
      return { value: duration(time), label: 'estimated recovery', warning: time > target,
        guidance: time <= target ? duration(target - time) + ' of margin inside the objective.' :
          target <= verification ? 'Verification alone consumes the time objective. Review the recovery plan.' :
            'Allow ' + duration(time - target) + ' more or sustain at least ' + Math.ceil(size * 1024 / (target - verification) / 60) + ' MiB/s.',
        measures: [['Transfer', duration(transfer), transfer / time], ['Verification', duration(verification), verification / time],
          ['Time budget used', number(time / target * 100) + '%', time / target]] };
    },
  },
  'service-budget': {
    fields: [['Availability target', '%', 90, 100, 0.001], ['Measurement window', 'days', 1, 366],
      ['Downtime so far', 'min', 0, 527040, 0.01], ['Planned outage', 'min', 0, 527040, 0.01]],
    presets: { Monthly: [99.9, 30, 9, 15], Quarterly: [99.99, 90, 8, 10] },
    method: 'Multiply total minutes by the allowed unavailability percentage. Deduct elapsed downtime and the planned outage. This model counts all downtime.',
    evaluate([target, days, used, planned]) {
      const allowed = days * 1440 * (100000 - Math.round(target * 1000)) / 100000;
      const free = Number((allowed - used - planned).toFixed(6));
      const utilization = (n: number) => allowed ? n / allowed : Number(n > 0);
      return { value: duration(free), label: free < 0 ? 'over budget' : 'remaining after plan', warning: free < 0,
        guidance: 'Total allowance is ' + duration(allowed) + '. ' + (used > allowed ? 'The existing outage already exceeds it.' :
          'A new outage can last up to ' + duration(allowed - used) + '.'),
        measures: [['Already used', duration(used), utilization(used)], ['After planned outage', duration(used + planned), utilization(used + planned)]] };
    },
  },
};
