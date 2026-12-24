const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const sourcePath = process.argv[2] ? path.resolve(process.argv[2]) : null;
const destinationPath = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (!sourcePath || !destinationPath) {
    throw new Error('Uso: node scripts/restore-db-copy.js <backup.sqlite> <novo-destino.sqlite>');
}
if (sourcePath === destinationPath) throw new Error('Origem e destino devem ser diferentes.');
if (!fs.existsSync(sourcePath)) throw new Error('Arquivo de backup não encontrado.');
if (fs.existsSync(destinationPath)) throw new Error('Destino já existe; restore não sobrescreve arquivo.');

const source = new DatabaseSync(sourcePath, { readOnly: true });
const integrity = source.prepare('PRAGMA integrity_check').all();
const foreignKeys = source.prepare('PRAGMA foreign_key_check').all();
const sourceVersion = source.prepare('PRAGMA user_version').get().user_version;
source.close();
if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || foreignKeys.length) {
    throw new Error('Backup não passou nas verificações SQLite.');
}

fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
fs.copyFileSync(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
const restored = new DatabaseSync(destinationPath, { readOnly: true });
const restoredIntegrity = restored.prepare('PRAGMA integrity_check').all();
const restoredForeignKeys = restored.prepare('PRAGMA foreign_key_check').all();
const restoredVersion = restored.prepare('PRAGMA user_version').get().user_version;
restored.close();
if (restoredVersion !== sourceVersion || restoredForeignKeys.length || restoredIntegrity[0]?.integrity_check !== 'ok') {
    throw new Error('A cópia restaurada não passou na verificação; destino deve permanecer isolado.');
}
const hash = crypto.createHash('sha256').update(fs.readFileSync(destinationPath)).digest('hex').toUpperCase();
console.log(JSON.stringify({ sourcePath, destinationPath, sha256: hash, userVersion: restoredVersion, integrity: 'ok', foreignKeyViolations: 0 }, null, 2));
