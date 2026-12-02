const jwt = require('jsonwebtoken');
const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e; };
const sign = u => jwt.sign({ id: String(u._id), role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '7d' });
function need(req, admin) {
  let u = null;
  try { u = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET); } catch {}
  if (!u) fail(401, 'Please sign in first');
  if (admin && u.role !== 'admin') fail(403, 'Only the shop owner can do that');
  return u;
}
const wrap = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (e) { if (!e.status) console.error(e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error, try again' }); }
};
module.exports = { fail, sign, need, wrap };
