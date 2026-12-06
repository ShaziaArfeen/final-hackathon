import mongoose from 'mongoose';

let cached = globalThis.__sahulatMongoose;
if (!cached) {
  cached = globalThis.__sahulatMongoose = { conn: null, promise: null, memoryServer: null };
}

export async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = (async () => {
      let uri = process.env.MONGODB_URI?.trim();

      if (!uri) {
        if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
          throw new Error('MONGODB_URI environment variable is required in production.');
        }
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        cached.memoryServer = await MongoMemoryServer.create();
        uri = cached.memoryServer.getUri();
        console.log('[DB] Using in-memory MongoDB for local development:', uri);
      }

      mongoose.set('strictQuery', true);
      const conn = await mongoose.connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10
      });
      console.log('[DB] Connected to MongoDB:', conn.connection.name);
      return conn;
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (cached.memoryServer) {
    await cached.memoryServer.stop();
    cached.memoryServer = null;
  }
  cached.conn = null;
  cached.promise = null;
}
