import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

export function getDatabaseStatus() {
  const state = mongoose.connection.readyState;
  return {
    state,
    status: READY_STATE_LABELS[state] ?? 'unknown',
  };
}

export async function connectDatabase(mongoUri) {
  if (!mongoUri) {
    logger.warn('MONGODB_URI is not configured; starting server without a database connection');
    return null;
  }

  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (error) => {
    logger.error('MongoDB connection error', { message: error.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    autoIndex: process.env.NODE_ENV !== 'production',
  });

  logger.info('MongoDB connected', {
    host: connection.connection.host,
    database: connection.connection.name,
  });

  return connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected cleanly');
  }
}
