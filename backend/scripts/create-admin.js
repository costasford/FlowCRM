'use strict';

/**
 * Create an admin account, or reset the password of an existing one.
 *
 *   npm run create-admin                       asks for everything
 *   ADMIN_EMAIL=you@example.com npm run create-admin
 *
 * The password is typed at a hidden prompt. For unattended setups it can be
 * passed as ADMIN_PASSWORD instead. It is never printed or logged.
 */
require('dotenv').config();

const readline = require('readline');
const { Writable } = require('stream');
const bcrypt = require('bcryptjs');

const MIN_LENGTH = 12;

// Asks one question on the terminal. With `hidden`, everything after the prompt
// is swallowed instead of echoed, so a password never appears on screen.
function ask(question, { hidden = false } = {}) {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding);
      callback();
    }
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(hidden ? answer : answer.trim());
    });
    muted = hidden;
  });
}

async function main() {
  const email = (process.env.ADMIN_EMAIL || await ask('Admin email: ')).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('That does not look like an email address.');
  }

  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    if (!process.stdin.isTTY) {
      throw new Error('No terminal to ask for a password. Set ADMIN_PASSWORD, or run with `docker compose exec` (without -T).');
    }
    password = await ask(`Password (at least ${MIN_LENGTH} characters): `, { hidden: true });
    const again = await ask('Repeat password: ', { hidden: true });
    if (password !== again) throw new Error('The two passwords do not match.');
  }
  if (password.length < MIN_LENGTH) {
    throw new Error(`The password must be at least ${MIN_LENGTH} characters long.`);
  }

  const { User, sequelize } = require('../models');
  const { endSessions } = require('../config/session');
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await User.findOne({ where: { email } });

  if (existing) {
    await existing.update({ passwordHash, role: 'admin', isActive: true, ...endSessions(existing) });
    console.log(`Updated ${email}: now an active admin with the new password.`);
  } else {
    const name = process.env.ADMIN_NAME || email.split('@')[0];
    await User.create({ name, email, passwordHash, role: 'admin', isActive: true });
    console.log(`Created admin ${email}.`);
  }

  await sequelize.close();
}

main().catch((error) => {
  console.error(`Could not create the admin: ${error.message}`);
  process.exit(1);
});
