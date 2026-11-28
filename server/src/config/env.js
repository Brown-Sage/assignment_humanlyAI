import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

function required(name) {
  const value = process.env[name];
  if (!value && nodeEnv === 'production') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (nodeEnv === 'production') {
  const trimmedSecret = jwtSecret.trim();
  if (Buffer.byteLength(trimmedSecret) < 32 || trimmedSecret === 'change-me-in-production-use-a-long-random-string') {
    throw new Error('JWT_SECRET must be an application-specific secret of at least 32 bytes in production');
  }
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: jwtSecret || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
    : ['http://localhost:5173'],
};
