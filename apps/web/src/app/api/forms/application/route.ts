import {submitPublicForm} from "../../../../lib/public-form-service";
export const runtime="nodejs";export const POST=(request:Request)=>submitPublicForm(request,"application");
