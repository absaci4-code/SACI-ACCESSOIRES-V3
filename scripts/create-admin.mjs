import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import { pool } from '../server/db.mjs';
const rl = readline.createInterface({ input, output });
try {
  const email = (await rl.question('Admin email: ')).trim().toLowerCase();
  const password = await rl.question('Admin password (12+ characters): ');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Email format is invalid.');
  if (password.length < 12) throw new Error('Password must be at least 12 characters.');
  const hash = await bcrypt.hash(password, 12);
  await pool.query('INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash', [email, hash]);
  console.log('Admin account created/updated. Keep these credentials private.');
} catch (err) { console.error(err.message); process.exitCode = 1; }
finally { rl.close(); await pool.end(); }
