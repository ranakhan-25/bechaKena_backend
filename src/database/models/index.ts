import type { ModelCtor } from "sequelize-typescript";

/**
 * Central registry of Sequelize models.
 *
 * Convention: every model file lives in `src/database/models/`
 * (e.g. `user.model.ts`, `shop.model.ts`, `ledger-entry.model.ts`)
 * and is added to this list once. Feature modules then use
 * `SequelizeModule.forFeature([Model])` to inject repositories —
 * models are never defined inside feature modules, so nothing is
 * written twice.
 *
 * No models yet: they are added feature by feature, with real data
 * only (no demo/sample models or seed data).
 */
export const databaseModels: ModelCtor[] = [];
