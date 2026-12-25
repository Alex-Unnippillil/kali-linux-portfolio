const { z } = require('zod');

// Configure Zod before constructing the first object schema. Its JavaScript
// compiler probes Function even when the browser would block that probe.
z.config({ jitless: true });

exports.z = z;
