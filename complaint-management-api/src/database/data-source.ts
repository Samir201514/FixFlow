import 'dotenv/config';
import { DataSource } from 'typeorm';
import { DirectComplaintTagManyToMany1798588800000 } from './migrations/1798588800000-DirectComplaintTagManyToMany.migration.js';
import { CreateAuditLogs1800000000000 } from './migrations/1800000000000-CreateAuditLogs.migration.js';
import { AddQueryIndexes1800000001000 } from './migrations/1800000001000-AddQueryIndexes.migration.js';

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const port = Number(process.env.DB_PORT ?? 5432);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('DB_PORT must be a valid TCP port');
}

export default new DataSource({
  type: 'postgres',
  host: requiredEnvironmentVariable('DB_HOST'),
  port,
  username: requiredEnvironmentVariable('DB_USERNAME'),
  password: requiredEnvironmentVariable('DB_PASSWORD'),
  database: requiredEnvironmentVariable('DB_DATABASE'),
  migrations: [
    DirectComplaintTagManyToMany1798588800000,
    CreateAuditLogs1800000000000,
    AddQueryIndexes1800000001000,
  ],
  migrationsTransactionMode: 'all',
  synchronize: false,
});
