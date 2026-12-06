import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import './load-env';

const pool = new pg.Pool({ 
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASS,
  port: Number(process.env.DB_PORT),
  ssl: process.env.DB_SSL === 'disable'
    ? false
    : { rejectUnauthorized: false }
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });
