const { db, oid } = require('../lib/db');
const { fail, need, wrap } = require('../lib/auth');
const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

async function restock(d, order) {
  for (const i of order.items) await d.collection('products').updateOne({ _id: oid(i.productId) }, { $inc: { stock: i.qty } });
}
module.exports = wrap(async (req, res) => {
  const user = need(req), d = await db(), orders = d.collection('orders');
  if (req.method === 'GET')                                                // READ
    return res.json(await orders.find(user.role === 'admin' ? {} : { userId: user.id }).sort({ createdAt: -1 }).toArray());

  if (req.method === 'POST') {                                             // CREATE (checkout)
    const { name, phone, address } = req.body || {};
    if (!name || !phone || !address) fail(400, 'Name, phone and delivery address are needed');
    const cart = await d.collection('carts').findOne({ userId: user.id });
    if (!cart || !cart.items.length) fail(400, 'Your cart is empty');
    const items = [], taken = [];
    try {
      for (const i of cart.items) {
        const p = await d.collection('products').findOneAndUpdate(
          { _id: oid(i.productId), stock: { $gte: i.qty } }, { $inc: { stock: -i.qty } }, { returnDocument: 'after' });
        if (!p) fail(400, 'Something in your cart just sold out. Check your cart and try again');
        taken.push(i);
        items.push({ productId: i.productId, name: p.name, price: p.price, qty: i.qty });
      }
    } catch (e) { await restock(d, { items: taken }); throw e; }
    const order = { userId: user.id, customer: user.name, name, phone, address, items,
      total: items.reduce((s, i) => s + i.price * i.qty, 0), status: 'pending', createdAt: new Date() };
    order._id = (await orders.insertOne(order)).insertedId;
    await d.collection('carts').updateOne({ userId: user.id }, { $set: { items: [] } });
    return res.status(201).json(order);
  }
  const order = await orders.findOne({ _id: oid(req.query.id) });
  if (!order) fail(404, 'Order not found');
  if (req.method === 'PUT') {                                              // UPDATE status (admin)
    need(req, true);
    if (!STATUSES.includes(req.body.status)) fail(400, 'Unknown status');
    await orders.updateOne({ _id: order._id }, { $set: { status: req.body.status } });
    return res.json({ ok: true });
  }
  if (req.method === 'DELETE') {                                           // DELETE / cancel
    if (user.role !== 'admin' && (order.userId !== user.id || order.status !== 'pending'))
      fail(403, 'Only pending orders can be cancelled');
    await restock(d, order);
    await orders.deleteOne({ _id: order._id });
    return res.json({ ok: true });
  }
  fail(405, 'Method not allowed');
});
