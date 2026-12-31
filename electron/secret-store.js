const fs = require('fs');
const path = require('path');

/**
 * API keys and cloud tokens, encrypted at rest with the operating system's credential store (Electron safeStorage:
 * Keychain on macOS, DPAPI on Windows, the desktop keyring on Linux). They used to sit in the page's localStorage as
 * plain text, readable by anything that could read the profile folder.
 *
 * The file holds only ciphertext. When no credential store is available (a Linux session without a keyring) the store
 * reports itself unavailable and the page keeps its old behaviour rather than losing keys.
 */

const NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,80}$/;
const MAX_VALUE = 50000;
const FILE_VERSION = 1;

const validName = (name) => typeof name === 'string' && NAME_PATTERN.test(name);
const validValue = (value) => typeof value === 'string' && value.length > 0 && value.length <= MAX_VALUE;

const createSecretStore = ({ safeStorage, filePath }) => {
  const available = () => {
    try {
      return Boolean(safeStorage && safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  };

  // Only "no file yet" means empty. A file that cannot be read now is left alone; a damaged one is copied aside
  // before anything is written over it (audit F-0464).
  const readEntries = (forWrite = false) => {
    let text;
    try {
      text = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' || !forWrite) return {};
      throw new Error('The saved keys could not be read, so nothing was changed. Try again.');
    }
    try {
      const data = JSON.parse(text);
      if (data && data.version === FILE_VERSION && data.entries && typeof data.entries === 'object') return { ...data.entries };
    } catch {
      // Damaged: handled below.
    }
    if (forWrite) fs.copyFileSync(filePath, `${filePath}.bad-${Date.now()}`);
    return {};
  };

  const writeEntries = (entries) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ version: FILE_VERSION, entries }, null, 2), { mode: 0o600 });
    fs.renameSync(temp, filePath);
  };

  const encrypt = (value) => safeStorage.encryptString(value).toString('base64');
  const decrypt = (cipher) => safeStorage.decryptString(Buffer.from(cipher, 'base64'));

  return {
    available,

    /** Every stored secret, decrypted. An entry that cannot be decrypted (profile copied to another machine) is skipped. */
    loadAll: () => {
      if (!available()) return {};
      const out = {};
      for (const [name, cipher] of Object.entries(readEntries())) {
        try {
          out[name] = decrypt(cipher);
        } catch {
          // Written by another user or machine: unusable here.
        }
      }
      return out;
    },

    set: (name, value) => {
      if (!available()) throw new Error('Secure storage is not available on this computer.');
      if (!validName(name)) throw new Error('Not a valid secret name.');
      if (!validValue(value)) throw new Error('A secret must be a non-empty text of reasonable length.');
      const entries = readEntries(true);
      entries[name] = encrypt(value);
      writeEntries(entries);
    },

    remove: (name) => {
      if (!validName(name)) throw new Error('Not a valid secret name.');
      const entries = readEntries(true);
      if (!(name in entries)) return;
      delete entries[name];
      writeEntries(entries);
    },

    /**
     * Stores several secrets at once (moving them out of localStorage). Returns the names that are now safely stored;
     * the caller deletes only those from its plain-text copy. Invalid entries are skipped, never stored.
     */
    migrate: (secrets) => {
      if (!available()) return [];
      const entries = readEntries(true);
      const stored = [];
      for (const [name, value] of Object.entries(secrets && typeof secrets === 'object' ? secrets : {})) {
        if (!validName(name) || !validValue(value)) continue;
        entries[name] = encrypt(value);
        stored.push(name);
      }
      if (stored.length) writeEntries(entries);
      return stored;
    },
  };
};

module.exports = { createSecretStore, validName, validValue };
