const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const sourcePath = path.resolve(process.env.DRAGON_ONE_DB_PATH || path.join(__dirname, '../data/dragon-one.sqlite'));
const outputArg = process.argv[2];
if (!outputArg) throw new Error('Uso: node scripts/backup-db.js <novo-arquivo.sqlite>');
const outputPath = path.resolve(outputArg);
if (outputPath === sourcePath) throw new Error('O destino não pode ser o banco de origem.');
if (!fs.existsSync(sourcePath)) throw new Error('Banco de origem não encontrado.');
if (fs.existsSync(outputPath)) throw new Error('Destino já existe; backup não será sobrescrito.');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const source = new DatabaseSync(sourcePath, { readOnly: true });
const image = source.serialize();
source.close();
const temporaryPath = `${outputPath}.${process.pid}.partial`;
fs.writeFileSync(temporaryPath, image, { flag: 'wx' });
fs.renameSync(temporaryPath, outputPath);

const verify = new DatabaseSync(outputPath, { readOnly: true });
const integrity = verify.prepare('PRAGMA integrity_check').all();
const foreignKeys = verify.prepare('PRAGMA foreign_key_check').all();
const userVersion = verify.prepare('PRAGMA user_version').get().user_version;
verify.close();
if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || foreignKeys.length) {
    throw new Error('Backup criado, mas a verificação SQLite falhou; mantenha-o isolado e não o use para restore.');
}
const hash = crypto.createHash('sha256').update(fs.readFileSync(outputPath)).digest('hex').toUpperCase();
console.log(JSON.stringify({ outputPath, bytes: fs.statSync(outputPath).size, sha256: hash, userVersion, integrity: 'ok', foreignKeyViolations: 0 }, null, 2));
