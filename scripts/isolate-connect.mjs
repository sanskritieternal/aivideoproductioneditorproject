// A test launch must not write over, or delete, the connection file of the editor the person is using (audit F-0694).
// Import this first: the launched editor inherits the variable, and the script reads the same file.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.STUDIO_CONNECT_FILE ||= join(mkdtempSync(join(tmpdir(), 'studio-test-connect-')), 'studio-connect.json');
export const connectFile = process.env.STUDIO_CONNECT_FILE;
