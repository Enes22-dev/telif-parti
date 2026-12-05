import "server-only";
import { localDesignPreviewAllowed } from "@cem/core/security";
export function designPreviewEnabled():boolean {
  return localDesignPreviewAllowed(process.env.CEM_ADMIN_DESIGN_PREVIEW,process.env.CEM_ADMIN_ORIGIN);
}
