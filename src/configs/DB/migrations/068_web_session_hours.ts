import sequelize from "../sequelize";

/**
 * How long a vault app sign-in lasts without use, chosen by the person in Settings:
 * 12 hours (the default, F18), 24 hours, 3, 7 or 14 days. A company's
 * "sign in again every N days" policy still ends a sign-in sooner.
 */
export const useTransaction = false;

const STATEMENTS = [
  `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "webSessionHours" INTEGER NOT NULL DEFAULT 12`,
];

export async function up() {
  try {
    for (const statement of STATEMENTS) await sequelize.query(statement);
  } catch (error: any) {
    if (error?.parent?.code === "42501" || error?.original?.code === "42501") {
      throw new Error(`Database user cannot alter these tables. As the table owner, run: ${STATEMENTS.join("; ")};`);
    }
    throw error;
  }
}
