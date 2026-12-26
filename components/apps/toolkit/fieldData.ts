/** Local format checks. Data is never executed or rendered as markup. */
const formats = [
  ['PNG', 'png', '89504E470D0A1A0A'],
  ['JPEG', 'jpg jpeg jpe', 'FFD8FF'],
  ['GIF', 'gif', '474946383761', '474946383961'],
  ['WebP', 'webp', '52494646........57454250'],
  ['PDF', 'pdf', '255044462D'],
  ['ZIP container', 'zip docx xlsx pptx odt ods epub jar apk', '504B0304', '504B0506', '504B0708'],
  ['Gzip', 'gz tgz', '1F8B08'],
  ['7-Zip', '7z', '377ABCAF271C'],
  ['WAV', 'wav', '52494646........57415645'],
  ['FLAC', 'flac', '664C6143'],
  ['Ogg', 'ogg opus oga ogv', '4F676753'],
  ['SQLite', 'sqlite sqlite3 db', '53514C69746520666F726D6174203300'],
  ['TIFF', 'tif tiff', '49492A00', '4D4D002A'],
  ['PCAP', 'pcap cap', 'D4C3B2A1', 'A1B2C3D4', '4D3CB2A1', 'A1B23C4D'],
  ['PCAPNG', 'pcapng', '0A0D0D0A'],
  ['ELF', 'elf so', '7F454C46'],
];

export const hexByte = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();

const explanations: Record<string, string> = {
  PNG: 'The marker 89 is followed by PNG, a line ending and control bytes that help detect text conversion.',
  JPEG: 'FF D8 starts the image. The next FF starts another marker.',
  GIF: 'The six letters and digits name the GIF87a or GIF89a revision.',
  WebP: 'RIFF identifies the container. After a four-byte size, WEBP identifies the image format.',
  PDF: 'The %PDF- marker normally precedes a document version number.',
  'ZIP container': 'PK and the next two bytes identify a ZIP record. Many document formats share this container.',
  Gzip: '1F 8B marks gzip. The byte 08 identifies DEFLATE compression.',
  '7-Zip': 'The 7z characters and four fixed marker bytes introduce a 7-Zip archive.',
  WAV: 'RIFF identifies the container. After a four-byte size, WAVE identifies waveform audio.',
  FLAC: 'The four case-sensitive characters fLaC identify a native FLAC audio stream.',
  Ogg: 'OggS marks an Ogg page. The media type is stored separately.',
  SQLite: 'SQLite format 3 followed by a zero byte identifies a database header.',
  TIFF: 'II or MM indicates byte order. The next two bytes encode the TIFF marker 42.',
  PCAP: 'The four-byte PCAP marker indicates byte order and timestamp resolution.',
  PCAPNG: 'The symmetric 0A 0D 0D 0A marker starts a PCAPNG section header.',
  ELF: '7F followed by ELF marks an object file. Its purpose depends on the remaining header.',
};

export function identify(bytes: Uint8Array, name: string) {
  const prefix = Array.from(bytes.slice(0, 16), hexByte).join('');
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  let partial = false;
  for (const [format, extensions, ...patterns] of formats) {
    const pattern = patterns.find((p) => new RegExp('^' + p).test(prefix));
    if (pattern)
      return { format, size: pattern.length / 2, matches: ext ? extensions.split(' ').includes(ext) : null,
        explanation: explanations[format], pattern, partial: false };
    if (prefix && patterns.some(p => p.length > prefix.length && new RegExp('^' + p.slice(0, prefix.length)).test(prefix))) {
      partial = true;
    }
  }
  return { format: 'Unknown format', size: 0, matches: null, partial, pattern: '',
    explanation: partial ? 'The header ends partway through a known prefix. More bytes are needed.' :
      'The available bytes do not establish a recognized format. Check the original source.' };
}

export const encodings = ['UTF-8 text', 'Base64', 'Hex bytes', 'URL component'] as const;
export type Encoding = (typeof encodings)[number];

function readBytes(input: string, from: Encoding) {
  let bytes: Uint8Array;
  if (from === 'Hex bytes') {
    const hex = input.replace(/\s+/g, '');
    if (hex.length % 2 || !/^[a-f\d]*$/i.test(hex)) throw Error('Enter two hexadecimal digits per byte.');
    bytes = Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  } else if (from === 'Base64') {
    const value = input.replace(/\s+/g, '');
    try {
      const decoded = atob(value);
      if (btoa(decoded).replace(/=+$/, '') !== value.replace(/=+$/, '')) throw Error();
      bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
    } catch {
      throw Error('Check the Base64 characters and padding.');
    }
  } else {
    try {
      bytes = new TextEncoder().encode(from === 'URL component' ? decodeURIComponent(input) : input);
    } catch {
      throw Error('Use valid percent escapes such as %20 and UTF-8 text.');
    }
  }
  return bytes;
}

export function convertText(input: string, from: Encoding, to: Encoding) {
  if (input.length > 65536) throw Error('Use up to 65,536 input characters.');
  const bytes = readBytes(input, from);
  let result: string;
  if (to === 'Hex bytes') result = Array.from(bytes, hexByte).join(' ');
  else if (to === 'Base64') result = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
  else {
    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      result = to === 'URL component' ? encodeURIComponent(text) : text;
    } catch {
      throw Error('These bytes are not valid UTF-8. Choose Hex bytes or Base64 to inspect them.');
    }
  }
  const decoded = readBytes(result, to);
  const encoder = new TextEncoder();
  return {
    result, size: bytes.length, inputSize: encoder.encode(input).length, outputSize: encoder.encode(result).length,
    matches: decoded.length === bytes.length && bytes.every((value, index) => value === decoded[index]),
  };
}

export type Note = { time: string; kind: 'Observation' | 'Action' | 'Follow-up'; text: string };
export type Report = { name: string; notes: Note[] };

export function readCase(text: string): Report {
  const data = JSON.parse(text);
  if (
    typeof data?.name !== 'string' ||
    data.name.length > 100 ||
    !Array.isArray(data.notes) ||
    data.notes.length > 100
  )
    throw Error();
  const notes = data.notes.map((entry: Note) => {
    if (
      !entry ||
      typeof entry.text !== 'string' ||
      !entry.text.trim() ||
      entry.text.length > 1200 ||
      !['Observation', 'Action', 'Follow-up'].includes(entry.kind) ||
      typeof entry.time !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(entry.time) ||
      new Date(entry.time + 'Z').toISOString().slice(0, 16) !== entry.time
    )
      throw Error();
    return { time: entry.time, kind: entry.kind, text: entry.text };
  });
  return { name: data.name, notes };
}
