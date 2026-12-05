// Deny by default until verified email + mandatory second factor + scoped auth exist.
export function GET() {return Response.json({error:"Management service is not configured"},{status:503,headers:{"Cache-Control":"no-store"}});}
export const POST=GET; export const PUT=GET; export const PATCH=GET; export const DELETE=GET;
