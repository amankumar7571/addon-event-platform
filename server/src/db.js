// Database connection.
// If MONGODB_URI is set (Atlas / local mongod) we use it. Otherwise, for a
// zero-setup local run, we spin up an in-memory MongoDB. Data in that mode
// lives only while the server is running — fine for dev/demo, not for prod.
//
// The in-memory server runs as a single-node REPLICA SET (not standalone):
// seat reservations use multi-document transactions, which MongoDB only
// allows on replica sets. Atlas M0 is a 3-node replica set, so transactions
// work in production the same way.
const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  let uri = process.env.MONGODB_URI;
  if (!uri) {
    // eslint-disable-next-line global-require
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    uri = memoryServer.getUri();
    console.log('[db] No MONGODB_URI set — using in-memory MongoDB replica set (data is temporary).');
  }
  await mongoose.connect(uri, { maxPoolSize: 10 });
  console.log('[db] Connected to MongoDB');
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

module.exports = { connectDB, disconnectDB };
