import { AdministrationLock, Permission, Role } from "../../database/models.js";
import { defaultRoles, registry, superKey } from "./registry.js";

export async function seedAdministration() {
  await AdministrationLock.updateOne(
    { key: "writes" },
    { $setOnInsert: { key: "writes" } },
    { upsert: true },
  );
  for (const entry of registry)
    await Permission.updateOne(
      { key: entry.key },
      { $setOnInsert: entry },
      { upsert: true },
    );
  for (const definition of defaultRoles) {
    const protectedRole = definition.key === superKey;
    const permissions = [
      ...new Set(["dashboard.read", ...definition.permissions]),
    ];
    await Role.updateOne(
      { systemKey: definition.key },
      {
        $setOnInsert: {
          systemKey: definition.key,
          name: definition.name,
          nameKey: definition.name.toLowerCase(),
          protected: protectedRole,
          active: true,
          ...(protectedRole ? {} : { permissions }),
        },
        ...(protectedRole
          ? { $addToSet: { permissions: { $each: permissions } } }
          : {}),
      },
      { upsert: true },
    );
  }
}
