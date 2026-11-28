import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Demo accounts cannot be seeded in production');
}

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash('Admin@123', 10);
  const userPassword = await bcrypt.hash('User@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@helpdesk.com' },
    update: {},
    create: {
      name: 'Admin User',
      email: 'admin@helpdesk.com',
      passwordHash: adminPassword,
      role: 'ADMIN',
    },
  });

  const john = await prisma.user.upsert({
    where: { email: 'john@example.com' },
    update: {},
    create: {
      name: 'John Doe',
      email: 'john@example.com',
      passwordHash: userPassword,
      role: 'USER',
    },
  });

  const jane = await prisma.user.upsert({
    where: { email: 'jane@example.com' },
    update: {},
    create: {
      name: 'Jane Smith',
      email: 'jane@example.com',
      passwordHash: userPassword,
      role: 'USER',
    },
  });

  const ticketCount = await prisma.ticket.count();
  if (ticketCount === 0) {
    await prisma.ticket.createMany({
      data: [
        {
          title: 'Payment charged twice for same invoice',
          description:
            'I was charged twice for invoice #INV-1042 on my credit card. Please refund the duplicate charge of $29.00.',
          category: 'BILLING',
          priority: 'HIGH',
          status: 'OPEN',
          authorId: john.id,
        },
        {
          title: 'Cannot log in after password reset',
          description:
            'After resetting my password using the email link, I still cannot log in. The page shows "invalid credentials".',
          category: 'ACCOUNT',
          priority: 'URGENT',
          status: 'IN_PROGRESS',
          authorId: john.id,
        },
        {
          title: 'Feature request: dark mode for dashboard',
          description: 'The dashboard is very bright at night. A dark mode toggle would be great.',
          category: 'FEATURE_REQUEST',
          priority: 'LOW',
          status: 'OPEN',
          authorId: jane.id,
        },
        {
          title: 'API returns 500 on file upload',
          description:
            'Uploading files larger than 5MB to the /api/files endpoint returns a 500 error intermittently.',
          category: 'TECHNICAL',
          priority: 'MEDIUM',
          status: 'RESOLVED',
          authorId: jane.id,
        },
      ],
    });
  }

  console.log('Seed complete:');
  console.log('  Admin  -> admin@helpdesk.com / Admin@123');
  console.log('  User   -> john@example.com / User@123');
  console.log('  User   -> jane@example.com / User@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
