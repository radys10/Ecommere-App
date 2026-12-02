const { db, oid } = require('../lib/db');
const { fail, need, wrap } = require('../lib/auth');

async function view(d, userId) {
  const cart = await d.collection('carts').findOne({ userId }) || { items: [] };
  const prods = await d.collection('products').find({ _id: { $in: cart.items.map(i => oid(i.productId)) } }).toArray();
  return cart.items.map(i => {
    const p = prods.find(x => String(x._id) === i.productId);
    return p && { productId: i.productId, qty: i.qty, name: p.name, price: p.price, stock: p.stock };
  }).filter(Boolean);
}
module.exports = wrap(async (req, res) => {
  const user = need(req), d = await db(), carts = d.collection('carts');
  const { productId, qty } = req.method === 'DELETE' ? req.query : (req.body || {});
  if (req.method === 'GET') return res.json(await view(d, user.id));       // READ
  if (req.method === 'DELETE') {                                           // DELETE one item or clear all
    await carts.updateOne({ userId: user.id }, productId ? { $pull: { items: { productId } } } : { $set: { items: [] } });
    return res.json(await view(d, user.id));
  }
  const p = await d.collection('products').findOne({ _id: oid(productId) });
  if (!p) fail(404, 'Product not found');
  const cart = await carts.findOne({ userId: user.id }) || { userId: user.id, items: [] };
  const line = cart.items.find(i => i.productId === productId);
  if (req.method === 'POST') {                                             // CREATE (add to cart)
    const next = (line ? line.qty : 0) + (parseInt(qty, 10) || 1);
    if (next > p.stock) fail(400, `Only ${p.stock} of ${p.name} in stock`);
    line ? (line.qty = next) : cart.items.push({ productId, qty: next });
  } else if (req.method === 'PUT') {                                       // UPDATE quantity
    const n = parseInt(qty, 10);
    if (!(n >= 1)) fail(400, 'Quantity must be at least 1');
    if (n > p.stock) fail(400, `Only ${p.stock} of ${p.name} in stock`);
    if (line) line.qty = n;
  } else fail(405, 'Method not allowed');
  await carts.updateOne({ userId: user.id }, { $set: { items: cart.items } }, { upsert: true });
  res.json(await view(d, user.id));
});
