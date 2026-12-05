import type { PrismaClient } from "../generated/client";
import { ipEntrySchema, ipPolicySchema } from "./panel-security";

// Runs only from the deployment operator CLI, using the database owner.
export async function addPanelIp(db: PrismaClient, input: string) {
  const entry = ipEntrySchema.parse({ cidr: input, label: "Operatör komutu" });
  return db.$transaction(async tx => {
    const row = await tx.panelAccessPolicy.findUniqueOrThrow({ where: { id: "panel" } });
    const policy = ipPolicySchema.parse({
      enabled: row.enabled, entries: row.entries, version: row.version,
    });
    if (policy.entries.some(existing => existing.cidr === entry.cidr)) {
      return "IP zaten listede.";
    }
    if (policy.entries.length === 64) throw new Error("PANEL_IP_LIMIT");

    const changed = await tx.panelAccessPolicy.updateMany({
      where: { id: row.id, version: row.version },
      data: { entries: [...policy.entries, entry], version: { increment: 1 } },
    });
    if (changed.count !== 1) throw new Error("Panel IP policy changed concurrently");
    await tx.auditEvent.create({
      data: { actorId: "system:operator", scope: "central", action: "PANEL_IP_POLICY_UPDATED", recordId: row.id },
    });
    return row.enabled ? "IP izin listesine eklendi." : "IP listeye eklendi. Panel IP listesi şu anda pasif.";
  }, { isolationLevel: "Serializable" });
}
