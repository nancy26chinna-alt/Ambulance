const mongoose = require('mongoose');

let memoryServer = null;
let dbMode = 'mongodb';

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smart_ambulance';
  const allowFallback = process.env.ENABLE_MEMORY_DB_FALLBACK === 'true';

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 1500,
    });
    dbMode = 'mongodb';
    console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return { conn, mode: dbMode };
  } catch (err) {
    if (!allowFallback) {
      console.error(`[DB] Connection failed: ${err.message}`);
      throw err;
    }

    console.warn(
      `[DB] Primary MongoDB (${mongoUri}) unavailable (${err.message}). Starting [DEMONSTRATION MODE] local MongoDB instance via mongodb-memory-server...`
    );
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    const conn = await mongoose.connect(memUri);
    dbMode = 'memory-demo';
    console.log(`[DB] [DEMONSTRATION MODE] In-memory MongoDB connected at ${memUri}`);
    return { conn, mode: dbMode };
  }
};

const getDbMode = () => dbMode;

const disconnectDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

module.exports = { connectDB, getDbMode, disconnectDB };
