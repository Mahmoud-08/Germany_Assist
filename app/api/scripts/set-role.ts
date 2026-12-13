// Gives an account a role (GM-57). There is no admin screen: roles are set here, on the machine
// that can reach the database, so nobody can make themselves an admin through the website.
//
//   npm run user:role -- <username> <user|reviewer|admin>
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Role } from '../src/generated/prisma/client';

async function main() {
  const [username, role] = process.argv.slice(2);
  const roles = Object.values(Role) as string[];
  if (!username || !role || !roles.includes(role)) {
    throw new Error(
      `Usage: npm run user:role -- <username> <${roles.join('|')}>`,
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set (app/api/.env)');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    // Usernames are stored lowercase.
    const { count } = await prisma.user.updateMany({
      where: { username: username.trim().toLowerCase() },
      data: { role: role as Role },
    });
    if (count === 0) throw new Error(`No account named "${username}"`);
    console.log(`${username} is now "${role}".`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
