import mongoose from 'mongoose';

let connectionPromise: Promise<typeof mongoose> | null = null;
let lastConnectionError: string | null = null;

export async function connectToMongo(): Promise<void> {
  const rawUri = process.env.MONGODB_URI?.trim() || '';
  const uri = rawUri.replace(/^["']|["']$/g, '').trim();
  if (!uri) {
    lastConnectionError = 'MONGODB_URI environment variable is not configured.';
    console.error(`[MongoDB] ${lastConnectionError}`);
    return;
  }

  if (mongoose.connection.readyState === 1) {
    lastConnectionError = null;
    return;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
        minPoolSize: 2,
      })
      .then((conn) => {
        lastConnectionError = null;
        console.log(`[MongoDB] Connected to Atlas database: ${conn.connection.name}`);
        return conn;
      })
      .catch((err: unknown) => {
        const rawMsg = err instanceof Error ? err.message : 'MongoDB connection failed.';
        lastConnectionError = rawMsg.toLowerCase().includes('bad auth')
          ? `${rawMsg} — Verify your MongoDB Atlas Database Access username/password in MONGODB_URI (remove < > brackets and URL-encode special characters like @, #, :).`
          : rawMsg;
        console.error(`[MongoDB] Connection error: ${lastConnectionError}`);
        connectionPromise = null;
        throw err;
      });
  }

  await connectionPromise;
}

export function getMongoStatus() {
  const stateMap: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    state: stateMap[readyState] ?? 'unknown',
    dbName: readyState === 1 ? mongoose.connection.name : null,
    error: lastConnectionError,
  };
}
