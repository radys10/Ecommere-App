// Usage: MONGODB_URI=... node scripts/seed.js   (loads db/products.json into the products collection)
const { MongoClient } = require('mongodb');
const items = require('../db/products.json');
(async () => {
  const c = await new MongoClient(process.env.MONGODB_URI).connect();
  const col = c.db(process.env.DB_NAME || 'nukkad').collection('products');
  await col.deleteMany({});
  await col.insertMany(items.map(p => ({ image: '', ...p, createdAt: new Date() })));
  console.log('Seeded', items.length, 'products');
  await c.close();
})();
