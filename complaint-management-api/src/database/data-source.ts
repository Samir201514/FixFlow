import 'dotenv/config';
import { DataSource } from 'typeorm';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,

  // Find all compiled entity files.
  entities: ['dist/**/*.entity.js'],

  // Find compiled migration files.
  migrations: ['dist/database/migrations/*.js'],

  synchronize: false,
  migrationsTransactionMode: 'all',
});
