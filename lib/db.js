const { MongoClient, ObjectId } = require('mongodb');
let client;
async function db() {
  if (!client) client = new MongoClient(process.env.MONGODB_URI).connect();
  return (await client).db(process.env.DB_NAME || 'nukkad');
}
function oid(id) {
  if (!ObjectId.isValid(id)) { const e = new Error('Invalid id'); e.status = 400; throw e; }
  return new ObjectId(id);
}
module.exports = { db, oid, ObjectId };
