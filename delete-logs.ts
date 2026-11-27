import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import * as dotenv from 'dotenv'

dotenv.config()

const connectionString = process.env.DATABASE_URL as string
const pool = new Pool({ connectionString })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  const result = await prisma.zaloMessageLog.deleteMany({
    where: {
      success: false,
      messageType: 'PAYMENT_CONFIRM',
      sentAt: {
        gte: new Date('2026-09-09T00:00:00.000Z'),
        lt: new Date('2026-09-12T00:00:00.000Z')
      }
    }
  })
  console.log(`Deleted ${result.count} logs`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
