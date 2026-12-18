import 'dotenv/config';
import { PrismaService } from './src/prisma/prisma.service';
const db = new PrismaService();
async function check() {
  try { await db.$queryRaw`SELECT 1`; console.log('Database connection OK'); }
  catch { process.exitCode = 1; console.error('Database connection failed'); }
  finally { await db.$disconnect(); }
}
void check();
