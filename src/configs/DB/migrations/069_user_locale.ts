import sequelize from "../sequelize";

/**
 * The language a person uses 2keevo in ("en" or "fr"). Empty until a client
 * says which; background emails to such accounts go out in English.
 */
export const useTransaction = false;

const STATEMENTS = [`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "locale" VARCHAR(2)`];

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
