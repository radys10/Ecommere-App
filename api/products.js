const { db, oid } = require('../lib/db');
const { fail, need, wrap } = require('../lib/auth');

function clean(b) {
  const p = { name: String(b.name || '').trim(), category: String(b.category || 'Other').trim(),
    description: String(b.description || '').trim(), image: String(b.image || '').trim(),
    color: b.color || '#c9902b', price: Number(b.price), stock: parseInt(b.stock, 10) };
  if (!p.name || !(p.price >= 0) || !(p.stock >= 0)) fail(400, 'Name, price and stock are required');
  return p;
}
module.exports = wrap(async (req, res) => {
  const col = (await db()).collection('products');
  const { id } = req.query;
  if (req.method === 'GET') {                                     // READ
    if (id) { const p = await col.findOne({ _id: oid(id) }); return p ? res.json(p) : fail(404, 'Product not found'); }
    return res.json(await col.find().sort({ createdAt: -1 }).toArray());
  }
  need(req, true);
  if (req.method === 'POST') {                                    // CREATE
    const p = { ...clean(req.body || {}), createdAt: new Date() };
    p._id = (await col.insertOne(p)).insertedId;
    return res.status(201).json(p);
  }
  if (req.method === 'PUT') {                                     // UPDATE
    const r = await col.findOneAndUpdate({ _id: oid(id) }, { $set: clean(req.body || {}) }, { returnDocument: 'after' });
    return r ? res.json(r) : fail(404, 'Product not found');
  }
  if (req.method === 'DELETE') {                                  // DELETE
    await col.deleteOne({ _id: oid(id) });
    await (await db()).collection('carts').updateMany({}, { $pull: { items: { productId: id } } });
    return res.json({ ok: true });
  }
  fail(405, 'Method not allowed');
});
