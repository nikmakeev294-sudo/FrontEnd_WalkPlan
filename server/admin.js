import { openDatabase } from './db.js';
import { email } from './validation.js';

try {
  const address = email(process.argv[2]);
  const db = openDatabase();
  try {
    const updated = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(address);
    if (!updated.changes) throw new Error('Спочатку зареєструйте цей обліковий запис.');
    console.log(`Обліковий запис ${address} отримав права адміністратора.`);
  } finally {
    db.close();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
