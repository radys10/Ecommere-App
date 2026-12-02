const bcrypt = require('bcryptjs');
const { db, oid } = require('../lib/db');
const { fail, sign, need, wrap } = require('../lib/auth');

module.exports = wrap(async (req, res) => {
  const users = (await db()).collection('users');
  if (req.method === 'GET') {            // who am I
    const u = await users.findOne({ _id: oid(need(req).id) });
    if (!u) fail(401, 'Account not found');
    return res.json({ user: { name: u.name, email: u.email, role: u.role } });
  }
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const { name, email, password } = req.body || {};
  const mail = String(email || '').trim().toLowerCase();
  if (req.query.action === 'signup') {
    if (!name || !mail.includes('@') || String(password || '').length < 6)
      fail(400, 'Add your name, a valid email and a password of 6+ characters');
    if (await users.findOne({ email: mail })) fail(409, 'That email already has an account');
    const user = { name: name.trim(), email: mail, password: await bcrypt.hash(password, 10),
      role: mail === (process.env.ADMIN_EMAIL || '').toLowerCase() ? 'admin' : 'customer', createdAt: new Date() };
    user._id = (await users.insertOne(user)).insertedId;
    return res.json({ token: sign(user), user: { name: user.name, email: mail, role: user.role } });
  }
  const user = await users.findOne({ email: mail });
  if (!user || !(await bcrypt.compare(String(password || ''), user.password))) fail(401, 'Wrong email or password');
  res.json({ token: sign(user), user: { name: user.name, email: mail, role: user.role } });
});
