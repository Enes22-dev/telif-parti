import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client";
import { databaseTransportAllowed, requireDatabaseUrl } from "./index";

export function createDatabase(connectionString=requireDatabaseUrl()) {
  if(!databaseTransportAllowed(connectionString,process.env.CEM_DB_TRANSPORT,process.env.NODE_ENV==="production"))throw new Error("Remote production PostgreSQL requires verified TLS");
  const adapter=new PrismaPg({connectionString,max:5,connectionTimeoutMillis:5000,idleTimeoutMillis:30000});
  return new PrismaClient({adapter,log:[]});
}
